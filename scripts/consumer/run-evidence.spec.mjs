import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  RUN_SCHEMA,
  classifyEvidence,
  classifyFailure,
  summarizePlaywright,
  writeEvidence,
} from './run-evidence.mjs';

/**
 * 0.34 regressions for the runtime consumer's evidence: a failed or interrupted run keeps its evidence and can
 * never be read as a success, and the verifier tells the five outcomes apart.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const work = mkdtempSync(join(tmpdir(), 'quartz-run-evidence-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

const passed = (overrides = {}) => ({
  schema: RUN_SCHEMA,
  runId: 'angular-21.2-20261211T000000Z-abcdef',
  fixture: 'angular-21.2',
  status: 'passed',
  phase: 'browsers',
  startedAt: '2026-12-11T00:00:00.000Z',
  completedAt: '2026-12-11T00:05:00.000Z',
  tarballs: { core: { file: 'c.tgz', sha256: 'a'.repeat(64) } },
  node: 'v22.23.1',
  browsersExecuted: true,
  server: { url: 'http://127.0.0.1:1', verified: true },
  e2e: { expected: 523, unexpected: 0, flaky: 0, skipped: 2 },
  failedTests: [],
  ...overrides,
});
const file = (name, record) => {
  const path = join(work, `${name}.json`);
  if (typeof record === 'string') writeFileSync(path, record);
  else writeEvidence(path, record);
  return path;
};

describe('classifyEvidence', () => {
  it('accepts a complete, consistent success', () => {
    expect(classifyEvidence(file('ok', passed())).outcome).toBe('successful');
  });

  it.each([
    ['unexpected results', { e2e: { expected: 5, unexpected: 1, flaky: 0, skipped: 0 } }],
    ['flaky results', { e2e: { expected: 5, unexpected: 0, flaky: 1, skipped: 0 } }],
    ['zero tests', { e2e: { expected: 0, unexpected: 0, flaky: 0, skipped: 0 } }],
    ['no statistics', { e2e: undefined }],
    ['no completion time', { completedAt: null }],
    ['listed failures', { failedTests: [{ id: 'x' }] }],
    ['an unverified server', { server: { url: 'http://localhost:1', verified: false } }],
  ])('a "passed" claim with %s is a failure, not a success', (_label, overrides) => {
    const result = classifyEvidence(file('bad', passed(overrides)));
    expect(result.outcome).toBe('failed');
    expect(result.problems[0]).toMatch(/inconsistent success claim/);
  });

  it('reports failed, interrupted, never-completed and not-executed runs', () => {
    expect(
      classifyEvidence(
        file('failed', passed({ status: 'failed', failure: { phase: 'build', message: 'boom' } })),
      ),
    ).toMatchObject({ outcome: 'failed', problems: [expect.stringMatching(/phase build: boom/)] });
    expect(classifyEvidence(file('int', passed({ status: 'interrupted' }))).outcome).toBe(
      'interrupted',
    );
    // SIGKILL leaves the record that was written before the work started.
    expect(
      classifyEvidence(file('running', passed({ status: 'running', completedAt: null }))),
    ).toMatchObject({
      outcome: 'interrupted',
      problems: [expect.stringMatching(/never completed/)],
    });
    expect(
      classifyEvidence(file('build', passed({ browsersExecuted: false, e2e: undefined }))).outcome,
    ).toBe('not-executed');
  });

  it('treats absent, unreadable, unknown and pre-0.34 records as missing evidence', () => {
    expect(classifyEvidence(join(work, 'absent.json')).outcome).toBe('missing');
    expect(classifyEvidence(file('garbage', '{ nope')).outcome).toBe('missing');
    expect(classifyEvidence(file('schema', passed({ schema: 'other/9' }))).outcome).toBe('missing');
    // The pre-0.34 success format had no status: it cannot prove which run it describes.
    const legacy = { fixture: 'angular-21.2', tarballs: {}, versions: {}, node: 'v22', e2e: {} };
    expect(classifyEvidence(file('legacy', legacy))).toMatchObject({
      outcome: 'missing',
      problems: [expect.stringMatching(/pre-0\.34 record/)],
    });
  });
});

describe('Playwright report summary', () => {
  const report = {
    stats: { expected: 3, unexpected: 2, flaky: 0, skipped: 1, duration: 1234.5 },
    suites: [
      {
        title: 'parity.spec.ts',
        specs: [],
        suites: [
          {
            title: 'file-upload',
            specs: [
              {
                title: 'accept filter',
                file: 'parity.spec.ts',
                line: 459,
                tests: [
                  {
                    projectName: 'webkit',
                    status: 'unexpected',
                    results: [
                      {
                        status: 'timedOut',
                        duration: 30033,
                        error: {
                          message:
                            'Error: page.goto: Test timeout of 30000ms exceeded.\nCall log: navigating',
                        },
                        attachments: [{ name: 'trace', path: '/r/trace.zip' }, { name: 'x' }],
                      },
                    ],
                  },
                  { projectName: 'chromium', status: 'expected', results: [{ status: 'passed' }] },
                ],
              },
              {
                title: 'teardown',
                file: 'parity.spec.ts',
                line: 419,
                tests: [
                  {
                    projectName: 'webkit',
                    status: 'unexpected',
                    results: [
                      {
                        status: 'timedOut',
                        duration: 30001,
                        error: {
                          message: '\u001b[31mbrowserContext.close: Test timeout\u001b[39m',
                        },
                        attachments: [],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  it('keeps counts, identifiers, classification and artifact paths', () => {
    const summary = summarizePlaywright(report);
    expect(summary.e2e).toEqual({ expected: 3, unexpected: 2, flaky: 0, skipped: 1 });
    expect(summary.failedTests.map((t) => t.id)).toEqual([
      'webkit › parity.spec.ts:459 › file-upload › accept filter',
      'webkit › parity.spec.ts:419 › file-upload › teardown',
    ]);
    expect(summary.failedTests[0]).toMatchObject({
      classification: 'navigation-timeout',
      attachments: [{ name: 'trace', path: '/r/trace.zip' }],
    });
    expect(summary.failedTests[1].error).toBe('browserContext.close: Test timeout');
    expect(summary.classification).toEqual({ 'context-close-timeout': 1, 'navigation-timeout': 1 });
  });

  it.each([
    ['page.goto: Timeout 30000ms exceeded.', 'navigation-timeout'],
    ['browserContext.close: Target closed', 'context-close-timeout'],
    ['net::ERR_CONNECTION_REFUSED at http://127.0.0.1:1/', 'connection-error'],
    ['consumer readiness: /forms was not hydrated', 'readiness'],
    ['Test timeout of 30000ms exceeded.', 'test-timeout'],
    ['expect(received).toBe(expected)', 'assertion'],
    ['something else', 'unclassified'],
  ])('%s → %s', (message, expected) => expect(classifyFailure(message)).toBe(expected));
});

describe('runtime harness evidence on failure and interruption (real run.mjs)', () => {
  const harness = (env, onRecord) =>
    new Promise((done) => {
      const results = mkdtempSync(join(work, 'results-'));
      const child = spawn(
        process.execPath,
        [join(ROOT, 'scripts/consumer/run.mjs'), '--fixture', 'angular-21.2'],
        {
          cwd: ROOT,
          env: { ...process.env, QUARTZ_CONSUMER_RESULTS: results, ...env },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      let output = '';
      child.stdout.on('data', (d) => (output += d));
      child.stderr.on('data', (d) => (output += d));
      onRecord?.(child, join(results, 'angular-21.2.json'));
      child.once('exit', (code, signal) =>
        done({ code, signal, output, results, evidence: join(results, 'angular-21.2.json') }),
      );
    });

  it('a run that fails records `failed` with its phase, and removes its work directory', async () => {
    const empty = mkdtempSync(join(work, 'no-artifacts-'));
    const run = await harness({ QUARTZ_RELEASE_ARTIFACTS: empty });
    expect(run.code).toBe(1);
    const record = JSON.parse(readFileSync(run.evidence, 'utf8'));
    expect(record).toMatchObject({ status: 'failed', phase: 'tarballs', browsersExecuted: false });
    expect(record.failure.phase).toBe('tarballs');
    expect(record.completedAt).toBeTruthy();
    expect(existsSync(record.workDir)).toBe(false);
    expect(classifyEvidence(run.evidence).outcome).toBe('failed');
  }, 60_000);

  it('a failed run replaces an earlier success instead of leaving it behind', async () => {
    const empty = mkdtempSync(join(work, 'no-artifacts-'));
    const results = mkdtempSync(join(work, 'stale-'));
    mkdirSync(results, { recursive: true });
    writeEvidence(join(results, 'angular-21.2.json'), passed());
    const run = await harness({
      QUARTZ_RELEASE_ARTIFACTS: empty,
      QUARTZ_CONSUMER_RESULTS: results,
    });
    expect(run.code).toBe(1);
    expect(classifyEvidence(join(results, 'angular-21.2.json')).outcome).toBe('failed');
  }, 60_000);

  it('an interrupted run records `interrupted`, exits 130 and cleans up', async () => {
    const artifacts = resolve(ROOT, 'release-artifacts');
    if (!existsSync(join(artifacts, 'release-manifest.json'))) return; // needs `pnpm release:pack`
    let sent = false;
    const run = await harness({ QUARTZ_RELEASE_ARTIFACTS: artifacts }, (child, evidence) => {
      // Interrupt once the harness is past its first phase (fixture generation runs next).
      const poll = setInterval(() => {
        try {
          const record = JSON.parse(readFileSync(evidence, 'utf8'));
          if (!sent && record.phase === 'assemble') {
            sent = true;
            clearInterval(poll);
            child.kill('SIGTERM');
          }
        } catch {
          /* not written yet */
        }
      }, 50);
      child.once('exit', () => clearInterval(poll));
    });
    expect(sent).toBe(true);
    expect(run.code).toBe(130);
    const record = JSON.parse(readFileSync(run.evidence, 'utf8'));
    expect(record).toMatchObject({ status: 'interrupted' });
    expect(record.failure.message).toMatch(/interrupted by SIGTERM/);
    expect(existsSync(record.workDir)).toBe(false);
    expect(classifyEvidence(run.evidence).outcome).toBe('interrupted');
  }, 120_000);
});

describe('verify CLI', () => {
  const cli = (...args) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [
        join(ROOT, 'scripts/consumer/run-evidence.mjs'),
        ...args,
      ]);
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.once('exit', (code) => done({ code, out }));
    });

  it('exits non-zero with --require passed unless every file is a success', async () => {
    const ok = file('cli-ok', passed());
    const bad = file('cli-bad', passed({ status: 'failed' }));
    expect((await cli('verify', ok, '--require', 'passed')).code).toBe(0);
    const failed = await cli('verify', ok, bad, '--require', 'passed');
    expect(failed.code).toBe(1);
    expect(failed.out).toMatch(/successful .*cli-ok[\s\S]*failed .*cli-bad/);
    // Without --require it reports and succeeds (diagnostic listing).
    expect((await cli('verify', bad)).code).toBe(0);
  });
});
