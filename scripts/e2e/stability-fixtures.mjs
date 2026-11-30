/**
 * Test fixtures for the 0.26 stability evidence (used by the release preflight tests). Builds a
 * report exactly as `scripts/e2e/stability.mjs` writes it for a qualifying PASS, by running the real
 * `runSeries` over Playwright-JSON-shaped results.
 */
import {
  PASS,
  STABILITY_CONTRACT,
  STABILITY_KIND,
  STABILITY_SCHEMA,
  runSeries,
  totals,
} from './stability-lib.mjs';

export function greenPlaywrightReport(browser, tests = 3) {
  return {
    config: {
      version: '1.59.0',
      workers: 2,
      metadata: { actualWorkers: 2 },
      projects: [{ name: browser, id: browser, retries: 0, repeatEach: 1 }],
    },
    suites: [
      {
        title: 'docs.spec.ts',
        specs: Array.from({ length: tests }, (_, i) => ({
          title: `test ${i + 1}`,
          file: 'docs.spec.ts',
          tests: [
            {
              expectedStatus: 'passed',
              status: 'expected',
              annotations: [],
              results: [{ status: 'passed', retry: 0 }],
            },
          ],
        })),
        suites: [],
      },
    ],
    errors: [],
    stats: { expected: tests, unexpected: 0, flaky: 0, skipped: 0 },
  };
}

export async function passingStabilityReport({
  commit,
  runId,
  rounds = STABILITY_CONTRACT.rounds,
} = {}) {
  const series = await runSeries({
    contract: { ...STABILITY_CONTRACT, rounds },
    execute: async ({ browser }) => ({
      exitCode: 0,
      report: greenPlaywrightReport(browser),
      startedAt: '2026-12-01T10:00:00.000Z',
      finishedAt: '2026-12-01T10:05:00.000Z',
      artifacts: {},
    }),
  });
  return {
    schema: STABILITY_SCHEMA,
    kind: STABILITY_KIND,
    contract: { ...STABILITY_CONTRACT, browsers: [...STABILITY_CONTRACT.browsers] },
    qualifying: true,
    diagnosticReasons: [],
    source: { commit, cleanTree: true, expectedCommit: commit },
    run: { githubRunId: String(runId), githubRunAttempt: '1' },
    environment: { browsers: { chromium: '145.0', firefox: '146.0', webkit: '26.0' } },
    build: { performed: true, docsCheck: PASS, outputFingerprint: 'f'.repeat(64), files: 900 },
    startedAt: '2026-12-01T10:00:00.000Z',
    finishedAt: '2026-12-01T11:15:00.000Z',
    rounds: series.rounds,
    failure: null,
    totals: totals(series.rounds),
    result: PASS,
    blockers: [],
  };
}
