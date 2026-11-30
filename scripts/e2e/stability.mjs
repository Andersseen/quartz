#!/usr/bin/env node
/**
 * RC stability series (0.26): five consecutive full E2E rounds, Chromium + Firefox + WebKit in
 * every round, CI profile (2 workers, 0 retries), one source commit, one validated build.
 *
 *   pnpm e2e:stability [options]
 *
 *   --out DIR                       evidence directory (default e2e-stability, git-ignored; wiped first)
 *   --expect-commit SHA             refuse to run unless HEAD is exactly this commit
 *   --execution-timeout-minutes N   wall-clock limit per browser execution (default 45)
 *   Diagnostic only — the report is then marked non-qualifying and its result can never be PASS:
 *   --rounds N, --browsers a,b      run a shorter series
 *   --skip-build                    reuse dist/analog/public (docs:check still runs)
 *   --allow-dirty                   run with local modifications
 *
 * Sequence: record the environment → `pnpm build:demo` → `pnpm docs:check` → fingerprint the
 * output → for each round, for each engine: check the port is free, run `scripts/e2e/run.mjs ci`
 * restricted to that engine with E2E_BUILD=skip (Playwright starts a fresh preview server and stops
 * it afterwards), with its own report / test-results / logs directories → verify HEAD, the working
 * tree and the build fingerprint are unchanged. The FIRST failure ends the series (fail-fast): no
 * test is re-run and no later execution starts. Reports and diagnostics are kept either way.
 *
 * Output: DIR/stability-report.json (schema in scripts/e2e/stability-lib.mjs), DIR/summary.md,
 * DIR/build.log, DIR/round-N/<engine>/{playwright-report,test-results,logs,output.log}.
 * Exit code 0 only for a qualifying PASS.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  createWriteStream,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRepositoryToolchain } from '../toolchain.mjs';
import {
  BLOCKED,
  PASS,
  STABILITY_CONTRACT,
  STABILITY_KIND,
  STABILITY_REPORT_FILE,
  STABILITY_SCHEMA,
  formatSummary,
  runSeries,
  totals,
  validateStabilityReport,
} from './stability-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SITE_DIR = join(ROOT, 'dist/analog/public');
const PORT = 5173;

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = argv[i + 1];
  return value && !value.startsWith('--') ? value : true;
};

const outDir = resolve(ROOT, String(opt('out', 'e2e-stability')));
const expectCommit = typeof opt('expect-commit') === 'string' ? opt('expect-commit') : undefined;
const skipBuild = opt('skip-build', false) === true;
const allowDirty = opt('allow-dirty', false) === true;
const timeoutMs = Number(opt('execution-timeout-minutes', 45)) * 60_000;
const contract = {
  ...STABILITY_CONTRACT,
  rounds: Number(opt('rounds', STABILITY_CONTRACT.rounds)),
  browsers:
    typeof opt('browsers') === 'string'
      ? String(opt('browsers'))
          .split(',')
          .map((b) => b.trim())
      : [...STABILITY_CONTRACT.browsers],
};
const diagnosticReasons = [
  contract.rounds !== STABILITY_CONTRACT.rounds && `--rounds ${contract.rounds}`,
  JSON.stringify(contract.browsers) !== JSON.stringify(STABILITY_CONTRACT.browsers) &&
    `--browsers ${contract.browsers.join(',')}`,
  skipBuild && '--skip-build',
  allowDirty && '--allow-dirty',
].filter(Boolean);

const say = (message) => console.log(`[e2e-stability] ${message}`);
const iso = () => new Date().toISOString();
const rel = (path) => relative(ROOT, path).split(sep).join('/');

function capture(command, args) {
  const r = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

const git = {
  head: () => capture('git', ['rev-parse', 'HEAD']),
  status: () => capture('git', ['status', '--porcelain', '--untracked-files=all']),
};

/** sha256 over every file of the served output (relative path + content hash), sorted. */
function fingerprint(dir) {
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const path = join(d, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push(path);
    }
  };
  walk(dir);
  files.sort();
  const hash = createHash('sha256');
  for (const file of files)
    hash.update(
      `${relative(dir, file).split(sep).join('/')}\0${createHash('sha256').update(readFileSync(file)).digest('hex')}\n`,
    );
  return { sha256: hash.digest('hex'), files: files.length };
}

function portFree(port) {
  return new Promise((done) => {
    const server = createServer();
    server.once('error', () => done(false));
    server.listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });
}

/** Launch each engine once to record its exact version; a launch failure blocks the series. */
function browserVersions(browsers) {
  const code = `
    import * as pw from '@playwright/test';
    const out = {};
    for (const name of JSON.parse(process.argv[1])) {
      try { const b = await pw[name].launch({ timeout: 120000 }); out[name] = b.version(); await b.close(); }
      catch (e) { out[name] = { error: String(e.message).split('\\n')[0] }; }
    }
    console.log(JSON.stringify(out));`;
  const r = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', code, JSON.stringify(browsers)],
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 10 * 60_000,
    },
  );
  try {
    return JSON.parse(r.stdout.trim().split('\n').pop());
  } catch {
    return Object.fromEntries(
      browsers.map((b) => [
        b,
        { error: `version probe failed: ${r.stderr?.trim().split('\n').pop() ?? r.status}` },
      ]),
    );
  }
}

/** The running child, so an interrupt reaches it (and the series then records the failure). */
let current = null;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    say(`received ${signal}; stopping the current execution`);
    current?.kill(signal);
  });

function runLogged(command, args, logFile, env = process.env) {
  return new Promise((done) => {
    const log = createWriteStream(logFile, { flags: 'a' });
    const child = spawn(command, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    current = child;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 10_000).unref();
    }, timeoutMs);
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk) => {
        process.stdout.write(chunk);
        log.write(chunk);
      });
    child.on('exit', (exitCode, signal) => {
      clearTimeout(timer);
      current = null;
      log.end(() => done({ exitCode, signal, timedOut }));
    });
  });
}

/** E2E_* knobs of the caller must not leak into a contract execution. */
function executionEnv(dirs, browser) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith('E2E_')),
  );
  return {
    ...env,
    CI: env.CI || '1', // forbidOnly: a committed `test.only` must fail instead of shrinking the suite
    E2E_PROFILE: contract.profile,
    E2E_WORKERS: String(contract.workers),
    E2E_RETRIES: String(contract.retries),
    E2E_BROWSERS: browser,
    E2E_BUILD: 'skip',
    E2E_PORT: String(PORT),
    E2E_REPORT_DIR: dirs.report,
    E2E_OUTPUT_DIR: dirs.testResults,
    E2E_LOG_DIR: dirs.logs,
  };
}

async function main() {
  assertRepositoryToolchain('the E2E stability runner');
  if (!outDir.startsWith(ROOT + sep))
    throw new Error(`--out must be inside the repository (${outDir})`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const startedAt = iso();
  const blockers = [];
  const commit = git.head();
  const initialStatus = git.status();
  const cleanTree = initialStatus === '';
  const report = {
    schema: STABILITY_SCHEMA,
    kind: STABILITY_KIND,
    contract,
    qualifying: diagnosticReasons.length === 0,
    diagnosticReasons,
    source: { commit, cleanTree, expectedCommit: expectCommit ?? null },
    run: process.env.GITHUB_RUN_ID
      ? {
          githubRunId: process.env.GITHUB_RUN_ID,
          githubRunAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
          repository: process.env.GITHUB_REPOSITORY ?? null,
          workflowRef: process.env.GITHUB_WORKFLOW_REF ?? null,
          url: `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`,
        }
      : null,
    environment: {
      os: `${os.type()} ${os.release()} ${os.arch()}`,
      runnerImage: process.env.ImageOS
        ? { name: process.env.ImageOS, version: process.env.ImageVersion ?? null }
        : null,
      cpus: os.cpus().length,
      memoryGiB: Math.round(os.totalmem() / 2 ** 30),
      loadAverageAtStart: os.loadavg().map((n) => Number(n.toFixed(2))),
      node: process.version,
      pnpm: capture('pnpm', ['--version']),
      playwright: capture('pnpm', ['exec', 'playwright', '--version']),
      browsers: {},
    },
    build: { performed: false, docsCheck: null, outputFingerprint: null, files: null },
    startedAt,
    finishedAt: null,
    durationMs: null,
    rounds: [],
    failure: null,
    totals: null,
    result: BLOCKED,
    blockers,
  };
  const finish = (code) => {
    report.finishedAt = iso();
    report.durationMs = Date.parse(report.finishedAt) - Date.parse(startedAt);
    report.totals = totals(report.rounds);
    if (!blockers.length && report.qualifying) {
      const problems = validateStabilityReport({ ...report, result: PASS }, { commit });
      if (problems.length) blockers.push(...problems.map((p) => `self-check: ${p}`));
    }
    if (!report.qualifying)
      blockers.push(`non-qualifying diagnostic run (${diagnosticReasons.join(', ')})`);
    report.result = blockers.length ? BLOCKED : PASS;
    writeFileSync(join(outDir, STABILITY_REPORT_FILE), `${JSON.stringify(report, null, 2)}\n`);
    const summary = formatSummary(report);
    writeFileSync(join(outDir, 'summary.md'), summary);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    console.log(`\n${summary}`);
    say(`report: ${rel(join(outDir, STABILITY_REPORT_FILE))} — RESULT ${report.result}`);
    process.exit(report.result === PASS ? 0 : code || 1);
  };

  say(
    `source ${commit} (${cleanTree ? 'clean' : 'DIRTY'}), contract ${contract.rounds} × [${contract.browsers}], workers ${contract.workers}, retries ${contract.retries}`,
  );
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) blockers.push('cannot resolve HEAD');
  if (expectCommit && commit !== expectCommit)
    blockers.push(`HEAD is ${commit}, expected ${expectCommit}`);
  if (!cleanTree && !allowDirty) blockers.push(`working tree is not clean:\n${initialStatus}`);
  if (blockers.length) return finish(1);

  report.environment.browsers = browserVersions(contract.browsers);
  for (const [name, version] of Object.entries(report.environment.browsers))
    if (typeof version !== 'string')
      blockers.push(`${name} could not be launched: ${version.error}`);
  say(`browsers ${JSON.stringify(report.environment.browsers)}`);
  if (blockers.length) return finish(1);

  const buildLog = join(outDir, 'build.log');
  if (!skipBuild) {
    say('building the documentation site (pnpm build:demo)');
    const build = await runLogged('pnpm', ['build:demo'], buildLog);
    if (build.exitCode !== 0) {
      blockers.push(
        `pnpm build:demo failed (${build.signal ?? build.exitCode}); see ${rel(buildLog)}`,
      );
      return finish(1);
    }
    report.build.performed = true;
  }
  say('validating the build (pnpm docs:check)');
  const check = await runLogged('pnpm', ['docs:check'], buildLog);
  report.build.docsCheck = check.exitCode === 0 ? PASS : BLOCKED;
  if (check.exitCode !== 0) {
    blockers.push(`pnpm docs:check failed; see ${rel(buildLog)}`);
    return finish(1);
  }
  const built = fingerprint(SITE_DIR);
  report.build.outputFingerprint = built.sha256;
  report.build.files = built.files;
  say(`validated build ${built.sha256} (${built.files} files)`);

  const series = await runSeries({
    contract,
    log: say,
    execute: async ({ round, browser }) => {
      const base = join(outDir, `round-${round}`, browser);
      const dirs = {
        report: join(base, 'playwright-report'),
        testResults: join(base, 'test-results'),
        logs: join(base, 'logs'),
      };
      mkdirSync(dirs.logs, { recursive: true });
      const artifacts = {
        report: rel(dirs.report),
        testResults: rel(dirs.testResults),
        results: rel(join(dirs.logs, 'results.json')),
        serverLog: rel(join(dirs.logs, 'preview-server.log')),
        output: rel(join(base, 'output.log')),
      };
      if (!(await portFree(PORT)))
        throw new Error(
          `port ${PORT} is already in use; a contract execution must start its own preview server`,
        );
      const started = iso();
      const exit = await runLogged(
        process.execPath,
        [join(ROOT, 'scripts/e2e/run.mjs'), 'ci'],
        join(base, 'output.log'),
        executionEnv(dirs, browser),
      );
      let parsed = null;
      try {
        parsed = JSON.parse(readFileSync(join(dirs.logs, 'results.json'), 'utf8'));
      } catch {
        parsed = null;
      }
      return { ...exit, report: parsed, startedAt: started, finishedAt: iso(), artifacts };
    },
    checkInvariants: async () => {
      const problems = [];
      if (git.head() !== commit) problems.push(`HEAD moved from ${commit} to ${git.head()}`);
      if (git.status() !== initialStatus)
        problems.push('the working tree changed during the series');
      const now = fingerprint(SITE_DIR);
      if (now.sha256 !== built.sha256) problems.push(`the build output changed (${now.sha256})`);
      return problems;
    },
  });
  report.rounds = series.rounds;
  report.failure = series.failure;
  if (series.failure)
    blockers.push(
      `round ${series.failure.round} ${series.failure.browser} failed: ${series.failure.problems.join('; ')} — series stopped (fail-fast)`,
    );
  return finish(1);
}

main().catch((error) => {
  console.error(`[e2e-stability] ${error.stack ?? error.message}`);
  process.exit(1);
});
