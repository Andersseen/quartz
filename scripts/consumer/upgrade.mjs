#!/usr/bin/env node
/**
 * Upgrade scenario (0.28, baseline is the latest published release): published `@quartz-headless/*@<from>` → the candidate tarballs
 * (`consumer/upgrade/migration.json` names both versions).
 *
 * The clean-install matrix (`run.mjs`) never proves that an EXISTING application keeps working when its
 * Quartz packages are upgraded. This harness does, in a disposable Angular application outside the
 * workspace (`consumer/upgrade-app`, which only uses APIs that exist in the published baseline):
 *
 *   1. install the Angular fixture, then the PUBLISHED 0.16.0 packages from the npm registry
 *      (verified against the registry integrity recorded in docs/api/baselines/0.16.0/published.json);
 *   2. strict-AOT build, serve and drive it ("baseline");
 *   3. negative checks: a mismatched Core/Primitives line is rejected by npm WITHOUT `--force` or
 *      `legacy-peer-deps`;
 *   4. upgrade Core and Primitives TOGETHER to the candidate tarballs, verify peers and integrity;
 *   5. build and drive it again BEFORE any migration: only the migration-sensitive tests may fail;
 *   6. apply only the steps of consumer/upgrade/migration.json (each mapped to a section of the migration
 *      guide), rebuild (strict AOT + SSR + hydration) and drive the whole spec;
 *   7. prove nothing deep-imports Quartz, nothing patched the installed packages, and the servers that
 *      were used were identity-verified.
 *
 * Usage: node scripts/consumer/upgrade.mjs [--fixture angular-21.2] [--project chromium,firefox,webkit]
 *        [--consumer-node <path>] [--keep] [--published-from-tarballs <dir>]
 * Candidate tarballs: `QUARTZ_RELEASE_ARTIFACTS=<dir>` (release pipeline) or the built `dist/` (`pnpm build:lib`).
 * This is an internal verification, not an independent external adopter.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRepositoryToolchain } from '../toolchain.mjs';
import { startVerifiedServer } from './static-server.mjs';
import { resolveTarballs } from './tarballs.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : true;
};
const fixture = String(flag('fixture', 'angular-21.2'));
const projects = String(flag('project', 'chromium,firefox,webkit')).split(',');
const keep = flag('keep', false) || process.env['KEEP_CONSUMER_WORKDIR'];
const fixtureDir = join(ROOT, 'consumer/fixtures', fixture);
const migration = JSON.parse(readFileSync(join(ROOT, 'consumer/upgrade/migration.json'), 'utf8'));
const published = JSON.parse(
  readFileSync(join(ROOT, `docs/api/baselines/${migration.from}/published.json`), 'utf8'),
);
const GUIDE = join(ROOT, 'src/content/docs/migration/upgrading-to-0-21.md');
const PACKAGES = ['core', 'primitives'];

const fail = (message) => {
  console.error(`\n✗ upgrade(${fixture}): ${message}\n`);
  process.exitCode = 1;
  throw Object.assign(new Error(message), { printed: true });
};
if (!existsSync(join(fixtureDir, 'package.json'))) fail(`unknown fixture ${fixture}`);
{
  const major = Number(
    /(\d+)\./.exec(
      JSON.parse(readFileSync(join(fixtureDir, 'package.json'), 'utf8')).dependencies[
        '@angular/core'
      ].replace(/^[^\d]*/, ''),
    )?.[1],
  );
  if (!migration.baselineAngularMajors.includes(major))
    fail(
      `Angular ${major}: published ${migration.from} peers Angular ${migration.baselineAngularMajors.join('/')} only, so there is no ${migration.from} baseline to upgrade from on this fixture. Angular ${major} is verified as a clean ${migration.to} install: pnpm verify:consumer:runtime -- --fixture ${fixture}`,
    );
}
assertRepositoryToolchain('The upgrade harness (scripts/consumer/upgrade.mjs)');

const consumerNode = resolve(
  String(flag('consumer-node', process.env['QUARTZ_CONSUMER_NODE'] || process.execPath)),
);
const consumerEnv = {
  ...process.env,
  PATH: `${dirname(consumerNode)}${delimiter}${process.env['PATH'] ?? ''}`,
  CI: '1',
  NG_CLI_ANALYTICS: 'false',
  NO_COLOR: '1',
};
// Peers must resolve honestly: the scenario never loosens npm.
for (const name of [
  'npm_config_legacy_peer_deps',
  'npm_config_force',
  'NPM_CONFIG_LEGACY_PEER_DEPS',
  'NPM_CONFIG_FORCE',
])
  delete consumerEnv[name];
const npmBin = join(dirname(consumerNode), process.platform === 'win32' ? 'npm.cmd' : 'npm');
const npmCmd = existsSync(npmBin) ? npmBin : 'npm';
const work = mkdtempSync(join(tmpdir(), `quartz-upgrade-${fixture}-`));
const app = join(work, 'app');
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const sri = (file) => `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;
const npm = (npmArgs, opts = {}) =>
  execFileSync(npmCmd, npmArgs, { cwd: app, env: consumerEnv, stdio: 'inherit', ...opts });
/** npm that is EXPECTED to fail: returns { status, text } and never throws. */
const npmExpectFailure = (npmArgs) => {
  const r = spawnSync(npmCmd, npmArgs, { cwd: app, env: consumerEnv, encoding: 'utf8' });
  return { status: r.status, text: `${r.stdout}\n${r.stderr}` };
};
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const installedVersion = (name) =>
  readJson(join(app, 'node_modules', name, 'package.json')).version;
const report = { fixture, from: migration.from, to: undefined, phases: {}, checks: [] };
const ok = (name, detail = '') => {
  report.checks.push({ name, detail });
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
};
let server;
const stopServer = () => {
  server?.stop();
  server = undefined;
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(signal, () => {
    stopServer();
    process.exit(130);
  });
process.on('exit', stopServer);

function build(label) {
  console.log(`→ ng build (${label}: AOT, strictTemplates, SSR)`);
  rmSync(join(app, 'dist'), { recursive: true, force: true });
  rmSync(join(app, '.angular'), { recursive: true, force: true });
  execFileSync(
    consumerNode,
    [join(app, 'node_modules/@angular/cli/bin/ng.js'), 'build', '--configuration', 'production'],
    { cwd: app, env: consumerEnv, stdio: 'inherit' },
  );
}

async function serve() {
  stopServer();
  // The consumer's SSR server; identity-verified like every other harness server.
  server = await startVerifiedServer({
    root: join(app, 'dist/browser'),
    launch: (port) => ({
      command: consumerNode,
      args: ['serve.mjs', 'dist'],
      cwd: app,
      // Angular's SSRF guard rejects Host headers that are not allow-listed; the harness is addressed as 127.0.0.1.
      env: { ...consumerEnv, PORT: String(port), NG_ALLOWED_HOSTS: '127.0.0.1,localhost' },
    }),
  });
  console.log(`→ serving the ${'SSR'} build at ${server.url} (identity verified)`);
}

/** Runs the upgrade spec; returns the parsed Playwright JSON report. */
function drive(phase, extra = []) {
  const out = join(work, `e2e-${phase}.json`);
  const r = spawnSync(
    'pnpm',
    [
      'exec',
      'playwright',
      'test',
      '-c',
      'playwright.upgrade.config.ts',
      ...projects.flatMap((p) => ['--project', p]),
      ...extra,
    ],
    {
      cwd: ROOT,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: {
        ...process.env,
        CONSUMER_BASE_URL: server.url,
        UPGRADE_PHASE: phase,
        PLAYWRIGHT_JSON_OUTPUT_NAME: out,
      },
    },
  );
  const json = existsSync(out) ? readJson(out) : undefined;
  const tests = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? [])
      for (const t of spec.tests ?? [])
        tests.push({ title: spec.title, project: t.projectName, status: t.status });
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of json?.suites ?? []) walk(suite);
  return { status: r.status, tests, stats: json?.stats };
}

/** Every file of an installed package must equal the file in the tarball it came from. */
function hashTree(dir) {
  const out = {};
  const walk = (current) => {
    for (const name of readdirSync(current).sort()) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else out[relative(dir, path)] = sha256(path);
    }
  };
  walk(dir);
  return out;
}

try {
  const tarballs = resolveTarballs(work);
  const candidateVersion = readJson(join(ROOT, 'packages/core/package.json')).version;
  if (candidateVersion !== migration.to)
    fail(`candidate is ${candidateVersion}, the migration manifest is for ${migration.to}`);
  report.to = candidateVersion;
  report.tarballs = Object.fromEntries(
    PACKAGES.map((k) => [k, { file: tarballs[k].split('/').pop(), sha256: sha256(tarballs[k]) }]),
  );
  report.node = execFileSync(consumerNode, ['-p', 'process.version'], { encoding: 'utf8' }).trim();

  // ── Assemble the baseline application ─────────────────────────────────────
  console.log(`→ assembling the upgrade consumer in ${app} (Node ${report.node})`);
  cpSync(join(ROOT, 'consumer/app'), app, {
    recursive: true,
    filter: (src) => !/node_modules|\/dist(\/|$)|\.angular/.test(src),
  });
  rmSync(join(app, 'src/app/pages'), { recursive: true, force: true });
  rmSync(join(app, 'src/app/app.ts'));
  cpSync(join(ROOT, 'consumer/upgrade-app/src'), join(app, 'src'), { recursive: true });
  // Explicit readiness marker, set from the browser only.
  writeFileSync(
    join(app, 'src/main.ts'),
    `import { ApplicationRef } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

const root = document.documentElement;
bootstrapApplication(App, appConfig)
  .then((ref) => ref.injector.get(ApplicationRef).whenStable())
  .then(() => root.setAttribute('data-ready', 'true'))
  .catch((error) => {
    console.error(error);
    root.setAttribute('data-ready', 'failed');
  });
`,
  );
  cpSync(join(fixtureDir, 'package.json'), join(app, 'package.json'));
  cpSync(join(fixtureDir, 'package-lock.json'), join(app, 'package-lock.json'));
  console.log('→ npm ci (Angular toolchain from the fixture lockfile)');
  npm(['ci', '--no-audit', '--no-fund']);

  // ── 1. Published baseline ────────────────────────────────────────────────
  console.log(`→ installing the PUBLISHED ${migration.from} packages from the npm registry`);
  npm([
    'install',
    '--save-exact',
    '--no-audit',
    '--no-fund',
    `@quartz-headless/core@${migration.from}`,
    `@quartz-headless/primitives@${migration.from}`,
  ]);
  const lock0 = readJson(join(app, 'package-lock.json'));
  for (const key of PACKAGES) {
    const entry = lock0.packages[`node_modules/@quartz-headless/${key}`];
    if (entry.version !== migration.from) fail(`${key} resolved to ${entry.version}`);
    if (entry.integrity !== published.packages[key].integrity)
      fail(
        `${key}@${migration.from} integrity ${entry.integrity} differs from the registry value recorded in the baseline`,
      );
  }
  ok(
    'published baseline installed',
    `core/primitives ${migration.from}, integrity equals the recorded registry value`,
  );
  if (existsSync(join(app, '.npmrc'))) fail('the scenario must not use an .npmrc');
  npm(['ls', '@quartz-headless/core', '@quartz-headless/primitives'], { stdio: 'pipe' });
  ok('baseline peers resolve', 'npm ls reports no invalid or missing peer');
  const baselineTree = Object.fromEntries(
    PACKAGES.map((k) => [k, hashTree(join(app, `node_modules/@quartz-headless/${k}`))]),
  );

  // No deep imports into Quartz internals, ever (before and after).
  const deepImport = /from\s+['"]@quartz-headless\/(?:core|primitives)\/(?!forms['"])[^'"]*['"]/;
  const walkSources = (dir) =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? walkSources(p) : /\.(ts|html|css)$/.test(name) ? [p] : [];
    });
  const offenders = walkSources(join(app, 'src')).filter((f) =>
    deepImport.test(readFileSync(f, 'utf8')),
  );
  if (offenders.length) fail(`unsupported deep imports in: ${offenders.join(', ')}`);
  ok(
    'no unsupported deep imports',
    'only the package roots and @quartz-headless/primitives/forms are imported',
  );

  build(`baseline ${migration.from}`);
  await serve();
  report.phases.baseline = drive('baseline');
  stopServer();
  if (report.phases.baseline.status !== 0)
    fail(`baseline behaviour failed (see the Playwright output above)`);
  ok(
    'baseline compiles and behaves',
    `${report.phases.baseline.tests.length} test runs on published ${migration.from}`,
  );

  // ── 2. Negative checks: mismatched lines are rejected honestly ───────────
  // What npm really does with a mixed pair (measured, not assumed; the two directions differ):
  //  - NEW Primitives next to OLD Core: the new package's own peer range fails -> hard ERESOLVE, nothing installed.
  //  - NEW Core next to OLD Primitives: the old package's peer is overridden by the package the user named ->
  //    the install SUCCEEDS with an "ERESOLVE overriding peer dependency" warning and `npm ls` fails with
  //    an "invalid" entry. A consumer who ignores that warning is running an unsupported pair.
  const oldPair = PACKAGES.map((k) => `@quartz-headless/${k}@${migration.from}`);
  const lsInvalid = (label, name) => {
    const ls = npmExpectFailure(['ls', '@quartz-headless/core', '@quartz-headless/primitives']);
    if (ls.status === 0 || !new RegExp(`${name}@\\S+[^\\n]* invalid`).test(ls.text))
      fail(`${label}: npm ls must report ${name} as invalid:\n${ls.text.slice(0, 800)}`);
  };
  const coreAlone = npmExpectFailure(['install', '--no-audit', '--no-fund', tarballs.core]);
  if (
    !/ERESOLVE overriding peer dependency/.test(coreAlone.text) ||
    !coreAlone.text.includes('@quartz-headless/primitives')
  )
    fail(`Core alone: npm must warn naming Primitives:\n${coreAlone.text.slice(0, 800)}`);
  lsInvalid('Core alone', '@quartz-headless/core');
  ok(
    'Core upgraded alone is flagged',
    'npm warns (ERESOLVE overriding peer dependency); npm ls reports Core invalid',
  );
  npm(['install', '--no-audit', '--no-fund', ...oldPair]);
  npm(['ls', '@quartz-headless/core', '@quartz-headless/primitives'], { stdio: 'pipe' });

  const primitivesAlone = npmExpectFailure([
    'install',
    '--no-audit',
    '--no-fund',
    tarballs.primitives,
  ]);
  if (
    primitivesAlone.status === 0 ||
    !/ERESOLVE/.test(primitivesAlone.text) ||
    !primitivesAlone.text.includes('@quartz-headless/core')
  )
    fail(
      `Primitives alone must fail with ERESOLVE naming Core:\n${primitivesAlone.text.slice(0, 800)}`,
    );
  if (installedVersion('@quartz-headless/primitives') !== migration.from)
    fail('a rejected install changed the installed Primitives');
  ok(
    'Primitives upgraded alone is rejected',
    'npm ERESOLVE naming @quartz-headless/core; nothing installed',
  );

  // ── 3. Lockstep upgrade to the candidate ─────────────────────────────────
  console.log('→ upgrading Core and Primitives together to the candidate tarballs');
  npm(['install', '--no-audit', '--no-fund', tarballs.core, tarballs.primitives]);
  for (const key of PACKAGES)
    if (installedVersion(`@quartz-headless/${key}`) !== candidateVersion)
      fail(`${key} is ${installedVersion(`@quartz-headless/${key}`)} after the upgrade`);
  npm(['ls', '@quartz-headless/core', '@quartz-headless/primitives'], { stdio: 'pipe' });
  const peer = readJson(join(app, 'node_modules/@quartz-headless/primitives/package.json'))
    .peerDependencies['@quartz-headless/core'];
  if (peer !== `^${candidateVersion}`) fail(`Primitives peers Core "${peer}"`);
  ok(
    'lockstep upgrade resolved',
    `core/primitives ${candidateVersion}; Primitives peers Core ${peer}; npm ls clean`,
  );
  const afterTree = Object.fromEntries(
    PACKAGES.map((k) => [k, hashTree(join(app, `node_modules/@quartz-headless/${k}`))]),
  );
  if (JSON.stringify(afterTree) === JSON.stringify(baselineTree))
    fail('the installed files did not change');
  ok('installed files changed', `the upgrade replaced the ${migration.from} files`);

  // ── 4. Before migration: only the migration-sensitive tests may fail ─────
  // 0.21.0 needs no migration (steps: []): the application built for the published release is
  // upgraded as it is and must pass the whole suite, so there is nothing to prove necessary.
  if (migration.steps.length > 0) {
    build('upgraded, NOT migrated');
    await serve();
    const before = drive('upgraded', ['--grep-invert', '@migration']);
    if (before.status !== 0)
      fail('the non-migration-sensitive behaviour broke after the upgrade (see output above)');
    ok(
      'behaviour preserved without migration',
      `${before.tests.length} non-migration test runs pass on ${candidateVersion}`,
    );
    const sensitive = drive('upgraded', ['--grep', '@migration']);
    if (sensitive.status === 0)
      fail(
        'the migration-sensitive tests passed without the migration: the documented steps are not needed',
      );
    const failedTitles = [
      ...new Set(sensitive.tests.filter((t) => t.status !== 'expected').map((t) => t.title)),
    ].sort();
    if (failedTitles.length !== migration.steps.length)
      fail(
        `expected exactly ${migration.steps.length} migration-sensitive tests to fail without migration, got: ${failedTitles.join(' | ')}`,
      );
    ok('migration is required', `without it exactly these fail: ${failedTitles.join('; ')}`);
    report.phases.upgradedNotMigrated = {
      passing: before.tests.length,
      failingWithoutMigration: failedTitles,
    };
    stopServer();
  }

  // ── 5. Apply ONLY the documented migration steps ─────────────────────────
  const guide = readFileSync(GUIDE, 'utf8');
  // Heading slugs (lower-case, punctuation dropped, spaces to hyphens), which is what `#anchor` links use.
  const guideSlugs = [...guide.matchAll(/^#{2,4}\s+(.+)$/gm)].map((m) =>
    m[1]
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-'),
  );
  report.migrationSteps = [];
  for (const step of migration.steps) {
    if (!guideSlugs.includes(step.guideAnchor))
      fail(
        `migration step "${step.id}" has no heading that slugs to "${step.guideAnchor}" in the migration guide`,
      );
    const file = join(app, step.file);
    const text = readFileSync(file, 'utf8');
    if (text.split(step.from).length !== 2)
      fail(`migration step "${step.id}": "${step.from}" must occur exactly once in ${step.file}`);
    writeFileSync(file, text.replace(step.from, step.to));
    report.migrationSteps.push({ id: step.id, guideAnchor: step.guideAnchor, file: step.file });
    ok(`migration step applied: ${step.id}`, `${step.file} (guide #${step.guideAnchor})`);
  }

  build(`upgraded ${candidateVersion}, migrated`);
  await serve();
  report.phases.upgraded = drive('upgraded');
  if (report.phases.upgraded.status !== 0)
    fail('the migrated application failed (see the Playwright output above)');
  ok(
    'migrated application compiles and behaves',
    `${report.phases.upgraded.tests.length} test runs on ${candidateVersion} (strict AOT, SSR, hydration)`,
  );

  // ── 6. Nothing patched the installed packages ────────────────────────────
  for (const key of PACKAGES) {
    const extracted = join(work, `extract-${key}`);
    mkdirSync(extracted);
    execFileSync('tar', ['xzf', tarballs[key], '-C', extracted]);
    const expected = hashTree(join(extracted, 'package'));
    const actual = hashTree(join(app, `node_modules/@quartz-headless/${key}`));
    const drift = Object.keys({ ...expected, ...actual }).filter(
      (f) => expected[f] !== actual[f] && f !== 'package.json',
    );
    if (drift.length)
      fail(
        `installed @quartz-headless/${key} differs from its tarball: ${drift.slice(0, 5).join(', ')}`,
      );
  }
  ok(
    'installed packages are exactly the tarballs',
    'no local patches to node_modules/@quartz-headless/*',
  );
  const lock1 = readJson(join(app, 'package-lock.json'));
  for (const key of PACKAGES) {
    const entry = lock1.packages[`node_modules/@quartz-headless/${key}`];
    if (entry.integrity !== sri(tarballs[key]))
      fail(`${key}: lockfile integrity does not match the candidate tarball`);
  }
  ok('lockfile integrity equals the candidate tarballs');
  stopServer();

  mkdirSync(join(ROOT, 'consumer/results'), { recursive: true });
  writeFileSync(
    join(ROOT, 'consumer/results', `upgrade-${fixture}.json`),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    `\n✓ upgrade(${fixture}) ${migration.from} → ${candidateVersion} passed (${report.checks.length} checks)`,
  );
} catch (error) {
  process.exitCode = 1;
  if (!error.printed) console.error(error);
} finally {
  stopServer();
  if (keep) console.log(`(kept ${work})`);
  else rmSync(work, { recursive: true, force: true });
}
