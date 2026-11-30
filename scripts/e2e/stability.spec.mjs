/** 0.26 RC stability contract — runner logic with Playwright-JSON-shaped fixtures (no browsers). */
import { describe, expect, it } from 'vitest';
import {
  BLOCKED,
  PASS,
  STABILITY_CONTRACT,
  STABILITY_KIND,
  STABILITY_SCHEMA,
  formatSummary,
  runSeries,
  summarizePlaywrightReport,
  totals,
  validateStabilityReport,
} from './stability-lib.mjs';

const COMMIT = 'c'.repeat(40);

const result = (status = 'passed', retry = 0, message) => ({
  status,
  retry,
  ...(message ? { error: { message } } : {}),
});
const testEntry = (
  title,
  { status = 'expected', expectedStatus = 'passed', results, annotations = [] } = {},
) => ({
  title,
  file: 'docs.spec.ts',
  line: 1,
  tests: [
    {
      expectedStatus,
      status,
      annotations,
      results:
        results ??
        (status === 'skipped' ? [] : [result(status === 'unexpected' ? 'failed' : 'passed')]),
    },
  ],
});
const playwrightReport = (browser, specs, over = {}) => {
  const counted = (s) => specs.filter((spec) => spec.tests[0].status === s).length;
  return {
    config: {
      version: '1.59.0',
      workers: 2,
      metadata: { actualWorkers: 2 },
      projects: [{ name: browser, id: browser, retries: 0, repeatEach: 1 }],
      ...over.config,
    },
    suites: [{ title: 'docs.spec.ts', specs, suites: [] }],
    errors: over.errors ?? [],
    stats: {
      expected: counted('expected'),
      unexpected: counted('unexpected'),
      flaky: counted('flaky'),
      skipped: counted('skipped'),
      ...over.stats,
    },
  };
};
const green = (browser) =>
  playwrightReport(browser, [testEntry('a'), testEntry('b'), testEntry('c')]);

describe('summarizePlaywrightReport — one browser execution', () => {
  it('a clean run counts every test as passed with no problems', () => {
    const s = summarizePlaywrightReport(green('firefox'), { browser: 'firefox' });
    expect(s.problems).toEqual([]);
    expect(s.counts).toMatchObject({ total: 3, passed: 3, failed: 0, flaky: 0, skipped: 0 });
  });
  it('a failed test is reported with its first error line', () => {
    const report = playwrightReport('firefox', [
      testEntry('ok'),
      testEntry('catalogue click', {
        status: 'unexpected',
        results: [
          result('failed', 0, '\x1b[2mexpect(page).toHaveURL(expected) failed\x1b[22m\nmore'),
        ],
      }),
    ]);
    const s = summarizePlaywrightReport(report, { browser: 'firefox' });
    expect(s.failures[0]).toEqual({
      test: 'docs.spec.ts › catalogue click',
      status: 'failed',
      error: 'expect(page).toHaveURL(expected) failed',
    });
    expect(s.problems).toContain('1 test failed');
  });
  it('a flaky test is never a clean pass', () => {
    const report = playwrightReport('webkit', [
      testEntry('flaky one', { status: 'flaky', results: [result('failed'), result('passed', 1)] }),
    ]);
    const s = summarizePlaywrightReport(report, { browser: 'webkit' });
    expect(s.counts).toMatchObject({ flaky: 1, passed: 0 });
    expect(s.problems).toEqual(
      expect.arrayContaining(['1 test flaky', expect.stringMatching(/result recorded on retry 1/)]),
    );
  });
  it('distinguishes a declared skip from a test that did not run', () => {
    const report = playwrightReport('firefox', [
      testEntry('a'),
      testEntry('clipboard paste', {
        status: 'skipped',
        expectedStatus: 'skipped',
        annotations: [{ type: 'skip', description: 'no OS clipboard in Firefox' }],
      }),
      testEntry('interrupted', { status: 'skipped', expectedStatus: 'passed' }),
    ]);
    const s = summarizePlaywrightReport(report, { browser: 'firefox' });
    expect(s.counts).toMatchObject({ skipped: 2, expectedSkips: 1, unexpectedSkips: 1 });
    expect(s.expectedSkips).toEqual([
      { test: 'docs.spec.ts › clipboard paste', reason: 'no OS clipboard in Firefox' },
    ]);
    expect(s.problems).toContain('1 test skipped unexpectedly');
  });
  it('rejects retries, the wrong worker count, the wrong project and repeat-each', () => {
    const r = (config) =>
      summarizePlaywrightReport(playwrightReport('chromium', [testEntry('a')], { config }), {
        browser: 'chromium',
      }).problems.join();
    expect(r({ projects: [{ name: 'chromium', retries: 2, repeatEach: 1 }] })).toMatch(
      /retries 2, contract is 0/,
    );
    expect(r({ workers: 4, metadata: { actualWorkers: 4 } })).toMatch(
      /configured workers 4, contract is 2/,
    );
    expect(r({ projects: [{ name: 'chromium', retries: 0, repeatEach: 20 }] })).toMatch(
      /repeatEach 20/,
    );
    expect(
      summarizePlaywrightReport(green('firefox'), { browser: 'chromium' }).problems.join(),
    ).toMatch(/expected exactly the "chromium" project/);
  });
  it('missing/empty results, global errors and inconsistent stats are problems', () => {
    expect(summarizePlaywrightReport(null, { browser: 'webkit' }).problems).toEqual([
      'Playwright JSON results are missing or malformed',
    ]);
    expect(
      summarizePlaywrightReport(playwrightReport('webkit', []), { browser: 'webkit' }).problems,
    ).toContain('the suite reported no tests');
    expect(
      summarizePlaywrightReport(
        playwrightReport('webkit', [testEntry('a')], {
          errors: [{ message: 'webServer exited early' }],
        }),
        { browser: 'webkit' },
      ).problems,
    ).toContain('global error: webServer exited early');
    expect(
      summarizePlaywrightReport(
        playwrightReport('webkit', [testEntry('a')], { stats: { unexpected: 1 } }),
        { browser: 'webkit' },
      ).problems.join(),
    ).toMatch(/disagree/);
  });
});

function fakeExecutor(plan = {}) {
  const calls = [];
  const execute = async ({ round, browser }) => {
    calls.push(`${round}:${browser}`);
    const custom = plan[`${round}:${browser}`];
    if (custom instanceof Error) throw custom;
    return {
      exitCode: custom?.exitCode ?? 0,
      report: custom?.report ?? green(browser),
      startedAt: '2026-12-01T10:00:00.000Z',
      finishedAt: '2026-12-01T10:05:00.000Z',
      artifacts: {},
      ...custom?.outcome,
    };
  };
  return { execute, calls };
}

describe('runSeries — five consecutive rounds, fail-fast', () => {
  it('runs 5 × 3 in order and passes when every execution is clean', async () => {
    const { execute, calls } = fakeExecutor();
    const series = await runSeries({ execute, checkInvariants: async () => [] });
    expect(series.failure).toBeNull();
    expect(calls).toHaveLength(15);
    expect(calls.slice(0, 4)).toEqual(['1:chromium', '1:firefox', '1:webkit', '2:chromium']);
    expect(totals(series.rounds)).toMatchObject({ executions: 15, passed: 45 });
  });
  it('stops at the first failure: nothing after it runs and nothing is re-run', async () => {
    const failing = playwrightReport('firefox', [
      testEntry('a'),
      testEntry('b', { status: 'unexpected', results: [result('failed', 0, 'boom')] }),
    ]);
    const { execute, calls } = fakeExecutor({ '3:firefox': { exitCode: 1, report: failing } });
    const series = await runSeries({ execute });
    expect(calls).toEqual([
      '1:chromium',
      '1:firefox',
      '1:webkit',
      '2:chromium',
      '2:firefox',
      '2:webkit',
      '3:chromium',
      '3:firefox',
    ]);
    expect(series.failure).toMatchObject({ round: 3, browser: 'firefox' });
    expect(series.rounds[2].result).toBe(BLOCKED);
  });
  it('flaky / unexpected skip in an exit-0 run ends the series', async () => {
    const flaky = playwrightReport('webkit', [
      testEntry('x', { status: 'flaky', results: [result('failed'), result('passed', 1)] }),
    ]);
    expect(
      (await runSeries({ execute: fakeExecutor({ '1:webkit': { report: flaky } }).execute }))
        .failure,
    ).toMatchObject({ round: 1, browser: 'webkit' });
    const skipped = playwrightReport('chromium', [
      testEntry('y', { status: 'skipped', expectedStatus: 'passed' }),
    ]);
    expect(
      (await runSeries({ execute: fakeExecutor({ '5:chromium': { report: skipped } }).execute }))
        .failure,
    ).toMatchObject({ round: 5, browser: 'chromium' });
  });
  it('changed source/tree/build, unstartable, timed-out or result-less executions end the series', async () => {
    let n = 0;
    const a = fakeExecutor();
    const s = await runSeries({
      execute: a.execute,
      checkInvariants: async () => (++n === 4 ? ['the build output changed (deadbeef)'] : []),
    });
    expect(a.calls).toHaveLength(4);
    expect(s.failure.problems).toContain('the build output changed (deadbeef)');
    expect(
      (
        await runSeries({
          execute: fakeExecutor({ '1:chromium': new Error('port 5173 is already in use') }).execute,
        })
      ).failure.problems[0],
    ).toMatch(/could not run: port 5173/);
    expect(
      (
        await runSeries({
          execute: fakeExecutor({
            '2:firefox': { outcome: { exitCode: null, signal: 'SIGTERM', timedOut: true } },
          }).execute,
        })
      ).failure.problems[0],
    ).toMatch(/wall-clock limit/);
    expect(
      (
        await runSeries({
          execute: fakeExecutor({ '1:webkit': { outcome: { report: null } } }).execute,
        })
      ).failure.problems,
    ).toContain('Playwright JSON results are missing or malformed');
  });
});

async function passingReport(over = {}) {
  const series = await runSeries({ execute: fakeExecutor().execute });
  return {
    schema: STABILITY_SCHEMA,
    kind: STABILITY_KIND,
    contract: { ...STABILITY_CONTRACT, browsers: [...STABILITY_CONTRACT.browsers] },
    qualifying: true,
    diagnosticReasons: [],
    source: { commit: COMMIT, cleanTree: true, expectedCommit: COMMIT },
    run: { githubRunId: '777', githubRunAttempt: '1' },
    build: { performed: true, docsCheck: PASS, outputFingerprint: 'f'.repeat(64), files: 900 },
    rounds: series.rounds,
    failure: null,
    totals: totals(series.rounds),
    result: PASS,
    blockers: [],
    ...over,
  };
}

describe('validateStabilityReport — what counts as RC evidence', () => {
  it('a complete qualifying series bound to its commit and run is valid', async () => {
    expect(
      validateStabilityReport(await passingReport(), { commit: COMMIT, runId: '777' }),
    ).toEqual([]);
  });
  it('4 rounds, a missing browser, non-zero retries → invalid', async () => {
    const four = await passingReport();
    four.rounds = four.rounds.slice(0, 4);
    expect(validateStabilityReport(four).join()).toMatch(/4 rounds recorded, 5 required/);
    const missing = await passingReport();
    missing.rounds[2].executions = missing.rounds[2].executions.filter(
      (e) => e.browser !== 'webkit',
    );
    expect(validateStabilityReport(missing).join()).toMatch(/round 3 ran \[chromium,firefox\]/);
    expect(
      validateStabilityReport(
        await passingReport({ contract: { ...STABILITY_CONTRACT, retries: 2 } }),
      ).join(),
    ).toMatch(/contract retries 2/);
    const retry = await passingReport();
    retry.rounds[1].executions[1].config.projects[0].retries = 1;
    expect(validateStabilityReport(retry).join()).toMatch(/round 2 firefox: retries were not 0/);
  });
  it('flaky / failed / unexpected skips / shrunk suite → invalid', async () => {
    const flaky = await passingReport();
    Object.assign(flaky.rounds[4].executions[2].counts, { flaky: 1, passed: 2 });
    expect(validateStabilityReport(flaky).join()).toMatch(/round 5 webkit: 1 flaky/);
    const failed = await passingReport();
    Object.assign(failed.rounds[0].executions[0], { result: BLOCKED, exitCode: 1 });
    expect(validateStabilityReport(failed).join()).toMatch(/round 1 chromium: result BLOCKED/);
    const shrunk = await passingReport();
    Object.assign(shrunk.rounds[3].executions[1].counts, { total: 2, passed: 2 });
    expect(validateStabilityReport(shrunk).join()).toMatch(
      /firefox ran a different number of tests/,
    );
  });
  it('wrong commit/run, dirty tree, diagnostic, failed docs:check, blocked → invalid', async () => {
    const r = await passingReport();
    expect(validateStabilityReport(r, { commit: 'd'.repeat(40) }).join()).toMatch(
      /is not the expected/,
    );
    expect(validateStabilityReport(r, { runId: '778' }).join()).toMatch(
      /belongs to run 777, not 778/,
    );
    expect(
      validateStabilityReport(
        await passingReport({ source: { commit: COMMIT, cleanTree: false } }),
      ).join(),
    ).toMatch(/not clean/);
    expect(validateStabilityReport(await passingReport({ qualifying: false })).join()).toMatch(
      /non-qualifying/,
    );
    expect(
      validateStabilityReport(await passingReport({ result: BLOCKED, blockers: ['x'] })).join(),
    ).toMatch(/overall result is BLOCKED/);
    expect(validateStabilityReport(null)).toEqual(['stability report is missing or not JSON']);
  });
  it('the summary lists every execution', async () => {
    expect(
      formatSummary(await passingReport()).match(/^\| \d \| (chromium|firefox|webkit) \| PASS/gm),
    ).toHaveLength(15);
  });
});
