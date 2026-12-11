#!/usr/bin/env node
/**
 * Evidence record of one installed-package consumer run (`scripts/consumer/run.mjs`), 0.34.
 *
 * Before 0.34 the runtime harness wrote `consumer/results/<fixture>.json` only when the browser suite
 * passed: a failed run left either nothing or the PREVIOUS run's success file behind, and its Playwright
 * statistics were collected in a `finally` block whose result was never written (the `catch` called
 * `process.exit`, which skips `finally`). This module owns the record instead:
 *
 *  - the record is written as `running` before any consumer work starts and rewritten atomically at every
 *    phase, so a run that is killed (even with SIGKILL) leaves `running` behind, never an old success;
 *  - the final status is `passed`, `failed` or `interrupted`, with the phase that failed, the failed test
 *    identifiers and their classification, the server's exit and the artifact locations;
 *  - `classifyEvidence()` is the single verifier: it distinguishes successful, failed, interrupted,
 *    not-executed and missing evidence, and refuses a `passed` record whose counts disagree.
 *
 * The fields of the pre-0.34 success format (`fixture`, `tarballs`, `versions`, `node`, `toolchainNode`,
 * `tarballSource`, `playgroundFixtures`, `npm`, `negativeGeneratedExamples`, `e2e`) keep their meaning.
 * Nothing here is release evidence: publication is gated by the workflow's job results (acceptance.mjs).
 *
 * CLI: node scripts/consumer/run-evidence.mjs verify <file...> [--require passed]
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RUN_SCHEMA = 'quartz-consumer-run/1';
export const RUN_STATUSES = ['running', 'passed', 'failed', 'interrupted'];
/** Outcomes of `classifyEvidence`. */
export const OUTCOMES = ['successful', 'failed', 'interrupted', 'not-executed', 'missing'];
/** Bound for every list copied into the record (failed tests, server output lines). */
export const LIST_LIMIT = 50;

export const newRunId = (fixture, now = new Date()) =>
  `${fixture}-${now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')}-${randomBytes(3).toString('hex')}`;

/** Write the record atomically: a reader sees the previous complete record or the new one, never half. */
export function writeEvidence(file, record) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(record, null, 2) + '\n');
  renameSync(temporary, file);
}

/**
 * Failure class of one Playwright error message. Only mechanisms observed in real runs are named; anything
 * else is `assertion` (the test reached its check) or `unclassified`.
 */
export function classifyFailure(message = '') {
  const text = String(message);
  if (/page\.goto: .*time(d )?out/i.test(text)) return 'navigation-timeout';
  if (/browserContext\.close|context\.close/i.test(text)) return 'context-close-timeout';
  if (/net::ERR_|NS_ERROR_|Could not connect|ECONNREFUSED|Connection refused/i.test(text))
    return 'connection-error';
  if (/consumer readiness/i.test(text)) return 'readiness';
  if (/Test timeout of \d+ms exceeded/i.test(text)) return 'test-timeout';
  if (/expect\(|toBe|toEqual|toHave|toContain|toMatch/i.test(text)) return 'assertion';
  return 'unclassified';
}

/**
 * Bounded summary of a Playwright JSON report: counts plus every non-passing test with its identifier
 * (`project › file:line › title path`), first error line, classification and attachment paths.
 */
export function summarizePlaywright(report) {
  const failed = [];
  const walk = (suite, titles) => {
    for (const child of suite.suites ?? []) walk(child, [...titles, child.title].filter(Boolean));
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests ?? []) {
        const results = test.results ?? [];
        const last = results.at(-1);
        if (!last || test.status === 'expected' || test.status === 'skipped') continue;
        // Playwright reports a timed-out test as `Test timeout …` plus the call that was pending
        // (`page.goto: Test timeout …`): classify on all of them, show the most specific one.
        const messages = (last.errors?.length ? last.errors : [last.error])
          .map((e) => stripAnsi(e?.message ?? ''))
          .filter(Boolean);
        const shown =
          messages.find((m) => !/^Test timeout of \d+ms exceeded\.?$/.test(m.trim())) ??
          messages[0] ??
          '';
        failed.push({
          id: `${test.projectName} › ${spec.file}:${spec.line} › ${[...titles.slice(1), spec.title].join(' › ')}`,
          project: test.projectName,
          status: test.status,
          result: last.status,
          durationMs: last.duration,
          classification: classifyFailure(messages.join('\n')),
          error:
            shown
              .replace(/^Error: /, '')
              .split('\n')
              .find(Boolean)
              ?.slice(0, 300) ?? '',
          attachments: (last.attachments ?? [])
            .filter((a) => a.path)
            .map((a) => ({ name: a.name, path: a.path })),
        });
      }
  };
  for (const suite of report.suites ?? []) walk(suite, [suite.title]);
  const stats = report.stats ?? {};
  return {
    e2e: {
      expected: stats.expected ?? 0,
      unexpected: stats.unexpected ?? 0,
      flaky: stats.flaky ?? 0,
      skipped: stats.skipped ?? 0,
    },
    durationMs: Math.round(stats.duration ?? 0),
    failedTests: failed.slice(0, LIST_LIMIT),
    failedTestsTotal: failed.length,
    classification: Object.fromEntries(
      Object.entries(
        failed.reduce(
          (acc, t) => ({ ...acc, [t.classification]: (acc[t.classification] ?? 0) + 1 }),
          {},
        ),
      ).sort(),
    ),
  };
}

const stripAnsi = (text) => String(text).replace(/\u001b\[[0-9;]*m/g, '');

const REQUIRED = ['schema', 'runId', 'fixture', 'status', 'startedAt', 'tarballs', 'node'];

/**
 * The verifier. Returns `{ outcome, problems, record }` where outcome is one of OUTCOMES:
 *  - `missing`: no file, unreadable JSON, a pre-0.34 record without a status, or required fields absent;
 *  - `interrupted`: the run was interrupted, or it never finished (`running` left behind by a killed run);
 *  - `not-executed`: the run finished without a browser stage (`--stage install|build`), or the browser
 *    stage never started because an earlier phase failed is reported as `failed`, not this;
 *  - `failed`: the run reported a failure, OR claims `passed` with inconsistent counts (a record that
 *    cannot prove success never counts as success);
 *  - `successful`: `passed`, completed, browsers executed, unexpected = 0, flaky = 0, expected > 0.
 */
export function classifyEvidence(file) {
  if (!existsSync(file)) return { outcome: 'missing', problems: [`${file} does not exist`] };
  let record;
  try {
    record = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { outcome: 'missing', problems: [`${file} is not valid JSON: ${error.message}`] };
  }
  const absent = REQUIRED.filter((key) => record[key] === undefined || record[key] === null);
  if (record.schema !== undefined && record.schema !== RUN_SCHEMA)
    return { outcome: 'missing', problems: [`unknown schema ${record.schema}`], record };
  if (absent.length)
    return {
      outcome: 'missing',
      problems: [
        `required fields absent: ${absent.join(', ')} (a pre-0.34 record carries no status)`,
      ],
      record,
    };
  if (!RUN_STATUSES.includes(record.status))
    return { outcome: 'missing', problems: [`unknown status ${record.status}`], record };
  if (record.status === 'running')
    return {
      outcome: 'interrupted',
      problems: [`run ${record.runId} never completed (last phase: ${record.phase ?? 'unknown'})`],
      record,
    };
  if (record.status === 'interrupted')
    return {
      outcome: 'interrupted',
      problems: [`run ${record.runId} was interrupted (${record.failure?.message ?? 'signal'})`],
      record,
    };
  if (record.status === 'failed')
    return {
      outcome: 'failed',
      problems: [
        `run ${record.runId} failed in phase ${record.failure?.phase ?? 'unknown'}: ${record.failure?.message ?? ''}`.trim(),
      ],
      record,
    };
  // status === 'passed'
  if (!record.browsersExecuted)
    return {
      outcome: 'not-executed',
      problems: [`run ${record.runId} ran no browser stage`],
      record,
    };
  const problems = [];
  const e2e = record.e2e;
  if (!e2e) problems.push('passed without Playwright statistics');
  else {
    if (!(e2e.expected > 0)) problems.push('passed with zero expected tests');
    if (e2e.unexpected !== 0) problems.push(`passed with ${e2e.unexpected} unexpected results`);
    if (e2e.flaky !== 0) problems.push(`passed with ${e2e.flaky} flaky results (retries are 0)`);
  }
  if (!record.completedAt) problems.push('passed without a completion time');
  if ((record.failedTests ?? []).length) problems.push('passed while listing failed tests');
  if (record.server && record.server.verified !== true)
    problems.push('passed against a server whose identity was not verified');
  return problems.length
    ? {
        outcome: 'failed',
        problems: [`inconsistent success claim: ${problems.join('; ')}`],
        record,
      }
    : { outcome: 'successful', problems: [], record };
}

function main(argv) {
  const [command, ...rest] = argv;
  if (command !== 'verify') {
    console.error('usage: run-evidence.mjs verify <file...> [--require passed]');
    return 2;
  }
  const requireIndex = rest.indexOf('--require');
  const required = requireIndex === -1 ? undefined : rest[requireIndex + 1];
  const files = rest.filter(
    (arg, i) => requireIndex === -1 || (i !== requireIndex && i !== requireIndex + 1),
  );
  if (!files.length) {
    console.error('verify: no evidence file given');
    return 2;
  }
  let code = 0;
  for (const file of files) {
    const { outcome, problems, record } = classifyEvidence(resolve(file));
    const counts = record?.e2e ? JSON.stringify(record.e2e) : '';
    console.log(`${outcome.padEnd(12)} ${file} ${record?.runId ?? ''} ${counts}`.trimEnd());
    for (const problem of problems) console.log(`  - ${problem}`);
    for (const test of record?.failedTests ?? [])
      console.log(`  ✗ [${test.classification}] ${test.id}: ${test.error}`);
    if (required === 'passed' && outcome !== 'successful') code = 1;
  }
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2));
