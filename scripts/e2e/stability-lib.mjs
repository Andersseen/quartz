/**
 * RC stability evidence (0.26) — the five-round, three-engine, zero-retry contract.
 *
 * Pure logic shared by the runner (`scripts/e2e/stability.mjs`) and the release preflight
 * (`scripts/release/stability-evidence.mjs`): nothing here spawns processes, touches the network
 * or reads the clock except through injected functions, so the tests drive the real decisions.
 *
 * A series PASSES only when every one of the 5 × 3 executions ran the full suite of the same
 * source and the same validated build with 0 retries, 2 workers, no failure, no flaky result and
 * no unexpected skip. The first failing execution stops the series: nothing is re-run, nothing is
 * replaced, and five passing rounds are never picked out of a longer sequence.
 * Contract and rationale: docs/roadmap/0.26-rc-stability-evidence.md.
 */

export const STABILITY_SCHEMA = 1;
export const STABILITY_KIND = 'quartz-e2e-stability';
export const STABILITY_REPORT_FILE = 'stability-report.json';
/** Name of the workflow artifact that carries `stability-report.json` (release preflight reads it). */
export const STABILITY_EVIDENCE_ARTIFACT = 'release-stability-evidence';
export const STABILITY_WORKFLOW_PATH = '.github/workflows/release-stability.yml';

/** The RC requirement of docs/roadmap/1.0-validation.md (V1-REL-04), as data. */
export const STABILITY_CONTRACT = Object.freeze({
  rounds: 5,
  browsers: Object.freeze(['chromium', 'firefox', 'webkit']),
  workers: 2,
  retries: 0,
  profile: 'ci',
});

export const PASS = 'PASS';
export const BLOCKED = 'BLOCKED';

const SHA = /^[0-9a-f]{40}$/;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Walk every test entry of a Playwright JSON report (`specs[].tests[]`, any suite depth). */
function* playwrightTests(report) {
  const stack = [...(report?.suites ?? [])];
  while (stack.length) {
    const suite = stack.pop();
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? [])
        yield { title: [spec.file, spec.title].filter(Boolean).join(' › '), line: spec.line, test };
    }
    stack.push(...(suite.suites ?? []));
  }
}

const firstLine = (text) =>
  String(text ?? '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .find((line) => line.trim())
    ?.trim()
    .slice(0, 240) ?? '';

/**
 * Summarize ONE browser execution from Playwright's JSON reporter output.
 *
 * Statuses (Playwright): `expected` (clean pass, or an expected failure), `unexpected` (failed),
 * `flaky` (failed, then passed on a retry — impossible with 0 retries, so always a problem),
 * `skipped`. A skip is EXPECTED only when the test declared it (`expectedStatus === 'skipped'`,
 * i.e. `test.skip`/`fixme` with its reason); any other skipped test did not run (an interrupted
 * run, a crashed worker) and is an UNEXPECTED skip.
 */
export function summarizePlaywrightReport(report, { browser, contract = STABILITY_CONTRACT } = {}) {
  const problems = [];
  const counts = {
    total: 0,
    passed: 0,
    failed: 0,
    flaky: 0,
    skipped: 0,
    expectedSkips: 0,
    unexpectedSkips: 0,
  };
  const expectedSkips = [];
  const failures = [];
  if (!report || typeof report !== 'object' || !report.config || !Array.isArray(report.suites)) {
    return {
      counts,
      expectedSkips,
      failures,
      config: null,
      problems: ['Playwright JSON results are missing or malformed'],
    };
  }

  const projects = (report.config.projects ?? []).map((p) => ({
    name: p.name,
    retries: p.retries,
    repeatEach: p.repeatEach ?? 1,
  }));
  const workers = report.config.metadata?.actualWorkers ?? report.config.workers;
  const config = {
    playwright: report.config.version ?? null,
    workers,
    configuredWorkers: report.config.workers,
    projects,
  };
  if (projects.length !== 1 || projects[0].name !== browser)
    problems.push(
      `expected exactly the "${browser}" project, report has [${projects.map((p) => p.name).join(', ')}]`,
    );
  for (const p of projects) {
    if (p.retries !== contract.retries)
      problems.push(
        `project ${p.name} ran with retries ${p.retries}, contract is ${contract.retries}`,
      );
    if (p.repeatEach !== 1) problems.push(`project ${p.name} ran with repeatEach ${p.repeatEach}`);
  }
  if (report.config.workers !== contract.workers)
    problems.push(`configured workers ${report.config.workers}, contract is ${contract.workers}`);

  for (const { title, test } of playwrightTests(report)) {
    counts.total += 1;
    for (const result of test.results ?? [])
      if (result.retry > 0) problems.push(`${title}: result recorded on retry ${result.retry}`);
    switch (test.status) {
      case 'expected':
        counts.passed += 1;
        break;
      case 'flaky':
        counts.flaky += 1;
        failures.push({
          test: title,
          status: 'flaky',
          error: firstLine(test.results?.[0]?.error?.message),
        });
        break;
      case 'unexpected': {
        counts.failed += 1;
        const failed = (test.results ?? []).find(
          (r) => r.status !== 'passed' && r.status !== 'skipped',
        );
        failures.push({
          test: title,
          status: failed?.status ?? 'failed',
          error: firstLine(failed?.error?.message ?? failed?.errors?.[0]?.message),
        });
        break;
      }
      case 'skipped': {
        counts.skipped += 1;
        if (test.expectedStatus === 'skipped') {
          counts.expectedSkips += 1;
          const reason = (test.annotations ?? []).find(
            (a) => a.type === 'skip' || a.type === 'fixme',
          );
          expectedSkips.push({ test: title, reason: reason?.description ?? '(no reason given)' });
        } else {
          counts.unexpectedSkips += 1;
          failures.push({ test: title, status: 'skipped', error: 'did not run (unexpected skip)' });
        }
        break;
      }
      default:
        counts.failed += 1;
        failures.push({ test: title, status: String(test.status), error: 'unknown test status' });
    }
  }

  const stats = report.stats ?? {};
  if ((stats.unexpected ?? 0) !== counts.failed || (stats.flaky ?? 0) !== counts.flaky)
    problems.push(
      `report stats (unexpected ${stats.unexpected}, flaky ${stats.flaky}) disagree with the test entries (${counts.failed}, ${counts.flaky})`,
    );
  for (const error of report.errors ?? [])
    problems.push(
      `global error: ${firstLine(error.message ?? error.value ?? JSON.stringify(error))}`,
    );
  if (counts.total === 0) problems.push('the suite reported no tests');
  if (counts.failed) problems.push(`${plural(counts.failed, 'test')} failed`);
  if (counts.flaky) problems.push(`${plural(counts.flaky, 'test')} flaky`);
  if (counts.unexpectedSkips)
    problems.push(`${plural(counts.unexpectedSkips, 'test')} skipped unexpectedly`);

  return { counts, expectedSkips, failures, config, problems };
}

/** Decide one execution from its process exit and its summarized report. */
export function evaluateExecution({ exitCode, signal, timedOut, summary, invariantProblems = [] }) {
  const problems = [...(summary?.problems ?? [])];
  if (timedOut) problems.unshift('execution exceeded its wall-clock limit and was killed');
  else if (exitCode !== 0)
    problems.unshift(`playwright exited with ${signal ? `signal ${signal}` : `code ${exitCode}`}`);
  problems.push(...invariantProblems);
  return { result: problems.length ? BLOCKED : PASS, problems };
}

/**
 * Run the series. `execute({ round, browser })` performs one browser execution and resolves to
 * `{ exitCode, signal?, timedOut?, report (parsed JSON or null), startedAt, finishedAt, artifacts }`;
 * `checkInvariants()` returns problems (source/build changed since the series started). The first
 * failure stops everything: no later execution is started.
 */
export async function runSeries({
  contract = STABILITY_CONTRACT,
  execute,
  checkInvariants,
  log = () => {},
}) {
  const rounds = [];
  for (let round = 1; round <= contract.rounds; round++) {
    const entry = { round, result: PASS, executions: [] };
    rounds.push(entry);
    for (const browser of contract.browsers) {
      log(`round ${round}/${contract.rounds} · ${browser}: starting`);
      let outcome;
      try {
        outcome = await execute({ round, browser });
      } catch (error) {
        outcome = { exitCode: null, error: error.message, report: null, artifacts: {} };
      }
      const summary = summarizePlaywrightReport(outcome.report, { browser, contract });
      const invariantProblems = checkInvariants ? await checkInvariants() : [];
      const decision = evaluateExecution({ ...outcome, summary, invariantProblems });
      if (outcome.error) decision.problems.unshift(`execution could not run: ${outcome.error}`);
      if (outcome.error) decision.result = BLOCKED;
      const startedAt = outcome.startedAt ?? null;
      const finishedAt = outcome.finishedAt ?? null;
      entry.executions.push({
        browser,
        result: decision.result,
        exitCode: outcome.exitCode ?? null,
        signal: outcome.signal ?? null,
        startedAt,
        finishedAt,
        durationMs: startedAt && finishedAt ? Date.parse(finishedAt) - Date.parse(startedAt) : null,
        counts: summary.counts,
        expectedSkips: summary.expectedSkips,
        failures: summary.failures,
        config: summary.config,
        problems: decision.problems,
        artifacts: outcome.artifacts ?? {},
      });
      log(
        `round ${round}/${contract.rounds} · ${browser}: ${decision.result} — ${summary.counts.passed} passed, ${summary.counts.failed} failed, ${summary.counts.flaky} flaky, ${summary.counts.skipped} skipped${decision.problems.length ? ` (${decision.problems.join('; ')})` : ''}`,
      );
      if (decision.result !== PASS) {
        entry.result = BLOCKED;
        return {
          rounds,
          failure: { round, browser, problems: decision.problems, failures: summary.failures },
        };
      }
    }
  }
  return { rounds, failure: null };
}

/** Totals over every recorded execution. */
export function totals(rounds) {
  const sum = {
    executions: 0,
    passed: 0,
    failed: 0,
    flaky: 0,
    skipped: 0,
    expectedSkips: 0,
    unexpectedSkips: 0,
  };
  for (const round of rounds)
    for (const execution of round.executions) {
      sum.executions += 1;
      for (const key of [
        'passed',
        'failed',
        'flaky',
        'skipped',
        'expectedSkips',
        'unexpectedSkips',
      ])
        sum[key] += execution.counts?.[key] ?? 0;
    }
  return sum;
}

/**
 * Validate a stability report against the contract — used by the runner on its own output and by
 * the release preflight on the downloaded artifact. Returns a list of problems (empty = valid
 * PASS evidence). Optional bindings: `commit` (the tested source) and `runId` (the workflow run
 * that produced it).
 */
export function validateStabilityReport(
  report,
  { commit, runId, contract = STABILITY_CONTRACT } = {},
) {
  const problems = [];
  if (!report || typeof report !== 'object') return ['stability report is missing or not JSON'];
  if (report.schema !== STABILITY_SCHEMA)
    problems.push(`schema ${report.schema}, expected ${STABILITY_SCHEMA}`);
  if (report.kind !== STABILITY_KIND)
    problems.push(`kind "${report.kind}", expected "${STABILITY_KIND}"`);
  const c = report.contract ?? {};
  if (c.rounds !== contract.rounds)
    problems.push(`contract rounds ${c.rounds}, required ${contract.rounds}`);
  if (JSON.stringify(c.browsers) !== JSON.stringify(contract.browsers))
    problems.push(`contract browsers [${c.browsers}], required [${contract.browsers}]`);
  if (c.workers !== contract.workers)
    problems.push(`contract workers ${c.workers}, required ${contract.workers}`);
  if (c.retries !== contract.retries)
    problems.push(`contract retries ${c.retries}, required ${contract.retries}`);
  if (report.qualifying !== true)
    problems.push('the report is marked non-qualifying (diagnostic run)');

  const source = report.source ?? {};
  if (!SHA.test(source.commit ?? '')) problems.push('source.commit is not a full commit SHA');
  if (source.cleanTree !== true) problems.push('the working tree was not clean');
  if (commit !== undefined && source.commit !== commit)
    problems.push(`tested commit ${source.commit} is not the expected ${commit}`);
  if (runId !== undefined && String(report.run?.githubRunId ?? '') !== String(runId))
    problems.push(`report belongs to run ${report.run?.githubRunId ?? 'none'}, not ${runId}`);

  const build = report.build ?? {};
  if (build.performed !== true)
    problems.push('the documentation build was not performed by the series');
  if (build.docsCheck !== PASS)
    problems.push(`docs:check result is ${build.docsCheck ?? 'missing'}`);
  if (!/^[0-9a-f]{64}$/.test(build.outputFingerprint ?? ''))
    problems.push('build output fingerprint missing');

  const rounds = Array.isArray(report.rounds) ? report.rounds : [];
  if (rounds.length !== contract.rounds)
    problems.push(`${plural(rounds.length, 'round')} recorded, ${contract.rounds} required`);
  const testCounts = {};
  rounds.forEach((round, index) => {
    if (round.round !== index + 1) problems.push(`round ${index + 1} is numbered ${round.round}`);
    if (round.result !== PASS) problems.push(`round ${round.round} result is ${round.result}`);
    const executions = Array.isArray(round.executions) ? round.executions : [];
    const browsers = executions.map((e) => e.browser);
    if (JSON.stringify(browsers) !== JSON.stringify(contract.browsers))
      problems.push(`round ${round.round} ran [${browsers}], required [${contract.browsers}]`);
    for (const e of executions) {
      const where = `round ${round.round} ${e.browser}`;
      if (e.result !== PASS) problems.push(`${where}: result ${e.result}`);
      if (e.exitCode !== 0) problems.push(`${where}: exit code ${e.exitCode}`);
      const n = e.counts ?? {};
      if (!(n.passed > 0)) problems.push(`${where}: no passing tests`);
      if (n.failed) problems.push(`${where}: ${n.failed} failed`);
      if (n.flaky) problems.push(`${where}: ${n.flaky} flaky`);
      if (n.unexpectedSkips) problems.push(`${where}: ${n.unexpectedSkips} unexpected skips`);
      if (n.total !== (n.passed ?? 0) + (n.failed ?? 0) + (n.flaky ?? 0) + (n.skipped ?? 0))
        problems.push(`${where}: counts do not add up`);
      if (e.config?.workers !== contract.workers)
        problems.push(`${where}: ran with ${e.config?.workers} workers`);
      if (
        (e.config?.projects ?? []).some((p) => p.retries !== contract.retries) ||
        !e.config?.projects?.length
      )
        problems.push(`${where}: retries were not ${contract.retries}`);
      testCounts[e.browser] ??= new Set();
      testCounts[e.browser].add(n.total);
    }
  });
  for (const [browser, sizes] of Object.entries(testCounts))
    if (sizes.size > 1)
      problems.push(
        `${browser} ran a different number of tests across rounds (${[...sizes].join(', ')})`,
      );

  if (report.result !== PASS) problems.push(`overall result is ${report.result}`);
  if (Array.isArray(report.blockers) && report.blockers.length)
    problems.push(`report lists blockers: ${report.blockers.join('; ')}`);
  return problems;
}

/** Markdown summary of a report (job summary, local console). */
export function formatSummary(report) {
  const lines = [
    `### E2E stability series — ${report.result}`,
    '',
    `Source \`${report.source?.commit ?? '?'}\` (clean tree: ${report.source?.cleanTree}), contract ${report.contract?.rounds} rounds × [${report.contract?.browsers?.join(', ')}], ${report.contract?.workers} workers, ${report.contract?.retries} retries${report.qualifying ? '' : ' — **non-qualifying diagnostic run**'}.`,
    '',
    '| Round | Browser | Result | Passed | Failed | Flaky | Skipped (expected / unexpected) | Duration |',
    '| ---: | --- | --- | ---: | ---: | ---: | --- | ---: |',
  ];
  for (const round of report.rounds ?? [])
    for (const e of round.executions)
      lines.push(
        `| ${round.round} | ${e.browser} | ${e.result} | ${e.counts.passed} | ${e.counts.failed} | ${e.counts.flaky} | ${e.counts.expectedSkips} / ${e.counts.unexpectedSkips} | ${e.durationMs == null ? '—' : `${Math.round(e.durationMs / 1000)} s`} |`,
      );
  if (report.blockers?.length)
    lines.push('', '**Blockers**', '', ...report.blockers.map((b) => `- ${b}`));
  return `${lines.join('\n')}\n`;
}
