#!/usr/bin/env node
/**
 * CLI source-copy consumer (0.17): a fresh Angular app OUTSIDE the workspace receives Quartz source
 * through the real `quartz add` CLI, compiles with strict AOT against the installed Core peer and
 * is driven in Chromium/Firefox/WebKit.
 *
 * 0.33 adds the version boundary: with the PUBLISHED Core (npm 0.16.0) installed, copying this
 * checkout's source must be refused (exit 7) before anything is written, with guidance that never
 * names an unpublished npm version; with the candidate Core installed it must report a match; and the
 * published path — the CLI and source of the current release tag with its npm Core — must compile. The target's
 * package.json is never modified and nothing is installed by the CLI.
 *
 * Usage: node scripts/consumer/cli.mjs [--fixture angular-21.2] [--project chromium,...] [--keep]
 * Prerequisite: `pnpm build:lib` (only the Core tarball is installed: copied Primitives import it).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startVerifiedServer } from './static-server.mjs';
import { resolveTarballs } from './tarballs.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true;
};
const fixture = opt('fixture', 'angular-21.2');
const projects = String(opt('project', 'chromium,firefox,webkit')).split(',');
const env = { ...process.env, CI: '1', NG_CLI_ANALYTICS: 'false', NO_COLOR: '1' };
const run = (cmd, a, o = {}) => execFileSync(cmd, a, { stdio: 'inherit', env, ...o });
const work = mkdtempSync(join(tmpdir(), 'quartz-cli-consumer-'));
const app = join(work, 'my app'); // a space in the project path is deliberate
let server;
const cleanup = () => {
  server?.stop();
  server = undefined;
};
// An interrupted run (Ctrl+C, a closed terminal, CI cancellation) must not leave a server behind: an
// orphan holding a port was the mechanism behind the unexplained 0.27 failure.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(signal, () => {
    cleanup();
    process.exit(130);
  });
process.on('exit', cleanup);
const fail = (m) => {
  console.error(`\n✗ cli-consumer: ${m}\n`);
  process.exitCode = 1;
  const error = new Error(`cli-consumer: ${m}`);
  error.printed = true;
  throw error;
};
const cli = (cliArgs, { bin = join(ROOT, 'cli/bin/quartz.js'), cwd = app } = {}) =>
  spawnSync('node', [bin, ...cliArgs], { cwd, encoding: 'utf8' });
const context = JSON.parse(readFileSync(join(ROOT, 'docs/api/version-context.json'), 'utf8'));
const published = context.published;
const scaffold = (dir, { candidate = false } = {}) => {
  mkdirSync(dir, { recursive: true });
  cpSync(join(ROOT, 'consumer/cli-app'), dir, {
    recursive: true,
    filter: (s) => !/node_modules|\/dist(\/|$)|cli-app\/candidate/.test(s),
  });
  // 0.40: the candidate build also exercises Popover and Menu delays and activation modes. The
  // published release has none of those inputs, so the published-path app stays as it was.
  if (candidate) {
    const appFile = join(dir, 'src/app/app.ts');
    const base = readFileSync(appFile, 'utf8');
    const patched = base
      .replace(
        'import { DialogService }',
        "import { Interactions } from './interactions';\nimport { DialogService }",
      )
      .replace('imports: [', 'imports: [\n    Interactions,')
      .replace(
        '<button type="button" data-testid="open"',
        '<app-interactions></app-interactions>\n\n    <button type="button" data-testid="open"',
      );
    if ((patched.match(/Interactions|app-interactions/g) ?? []).length !== 4)
      fail('could not add the 0.40 interactions component to the CLI consumer app');
    writeFileSync(appFile, patched);
    cpSync(
      join(ROOT, 'consumer/cli-app/candidate/interactions.ts'),
      join(dir, 'src/app/interactions.ts'),
    );
  }
  const fx = join(ROOT, 'consumer/fixtures', fixture);
  cpSync(join(fx, 'package.json'), join(dir, 'package.json'));
  cpSync(join(fx, 'package-lock.json'), join(dir, 'package-lock.json'));
  run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir });
};
const installedCore = (dir) =>
  JSON.parse(readFileSync(join(dir, 'node_modules/@quartz-headless/core/package.json'), 'utf8'))
    .version;

try {
  const coreTarball = resolveTarballs(work).core;

  console.log('→ npm ci (Angular toolchain from the fixture lockfile)');
  scaffold(app, { candidate: true });
  const manifestBefore = readFileSync(join(app, 'package.json'), 'utf8');
  const dest = 'src/app/quartz sources';

  // Exercise a known missing export using the historical 0.16.0 regression fixture.
  const incompatibleCore = '0.16.0';
  console.log(
    `→ install the incompatible Core from npm (@quartz-headless/core@${incompatibleCore})`,
  );
  run(
    'npm',
    [
      'install',
      '--no-save',
      '--no-audit',
      '--no-fund',
      `@quartz-headless/core@${incompatibleCore}`,
    ],
    { cwd: app },
  );
  if (installedCore(app) !== incompatibleCore) fail(`expected Core ${incompatibleCore} installed`);
  console.log('→ quartz add with incompatible Core: must refuse (exit 7) and write nothing');
  const candidatePieces = ['accordion', 'dialog', 'resizable', 'popover', 'menu'];
  let r = cli(['add', ...candidatePieces, '-o', dest]);
  process.stdout.write(r.stdout);
  process.stdout.write(r.stderr);
  if (r.status !== 7) fail(`mismatched add exited ${r.status}, expected 7`);
  const guidance = r.stdout + r.stderr;
  if (!/QzIdGenerator/.test(guidance)) fail('mismatch guidance does not name QzIdGenerator');
  // While this checkout is ahead of npm the way back is the published tag; once its version is
  // published, installing it from npm is.
  if (context.candidate) {
    if (!guidance.includes(`git checkout ${published.tag}`))
      fail('mismatch guidance lacks the published-tag path');
    if (
      new RegExp(
        `npm install[^\\n]*@quartz-headless/(core|primitives)@\\^?${context.candidate.version.replace(/\./g, '\\.')}`,
      ).test(guidance)
    )
      fail('mismatch guidance recommends an unpublished npm version');
  } else if (!guidance.includes(`npm install @quartz-headless/core@^${published.version}`)) {
    fail('mismatch guidance lacks the npm install path');
  }
  if (/--force|--legacy-peer-deps/.test(guidance.replace(/Do not use --force[^\n]*/g, '')))
    fail('mismatch guidance recommends --force or --legacy-peer-deps');
  if (existsSync(join(app, dest))) fail('a refused add wrote files');
  if (readFileSync(join(app, 'package.json'), 'utf8') !== manifestBefore)
    fail('the CLI modified package.json');

  // 2. Candidate Core (the verified tarball) + this checkout's source: reported as a match.
  console.log('→ install the candidate Core peer from its tarball');
  run('npm', ['install', '--no-save', '--no-audit', '--no-fund', coreTarball], { cwd: app });
  console.log('→ quartz add (fresh directory, path with spaces)');
  r = cli(['add', ...candidatePieces, '-o', dest]);
  process.stdout.write(r.stdout);
  if (r.status !== 0) fail(`fresh add exited ${r.status}\n${r.stderr}`);
  if (
    !new RegExp(
      `@quartz-headless/core installed ${installedCore(app).replace(/\./g, '\\.')}: matches`,
    ).test(r.stdout)
  )
    fail('missing "installed Core matches" report');
  if (readFileSync(join(app, 'package.json'), 'utf8') !== manifestBefore)
    fail('the CLI modified package.json');

  console.log('→ quartz add again (existing directory): must be a clean no-op');
  r = cli(['add', ...candidatePieces, '-o', dest]);
  if (r.status !== 0 || !/already up to date/.test(r.stdout))
    fail(`repeat add was not idempotent (${r.status})\n${r.stderr}`);

  console.log('→ error paths return non-zero');
  const expectExit = (cliArgs, code) => {
    const res = cli(cliArgs);
    if (res.status !== code)
      fail(`quartz ${cliArgs.join(' ')} exited ${res.status}, expected ${code}`);
  };
  expectExit(['add', 'does-not-exist', '-o', dest], 3);
  expectExit(['add', 'accordion', '--output'], 2);
  writeFileSync(join(app, dest, 'accordion/index.ts'), '// local edit\n');
  expectExit(['add', 'accordion', '-o', dest], 4);
  expectExit(['add', 'accordion', '-o', dest, '--force'], 0);

  // Prove nothing resolves through the workspace.
  const copied = readFileSync(join(app, dest, 'dialog/dialog.service.ts'), 'utf8');
  if (/packages\/(core|primitives)\/src|\.\.\/\.\.\/packages/.test(copied))
    fail('copied source references the workspace');

  console.log('→ ng build (AOT, strictTemplates, optimized) against copied source');
  run('npx', ['ng', 'build'], { cwd: app });

  // 3. The published path: the CLI and source of the release tag, with npm Core at that version.
  console.log(`→ published path: ${published.tag} source + npm Core ${published.version}`);
  // A shallow CI checkout has no tags: fetch exactly this one (read-only, no other refs change).
  if (
    spawnSync('git', ['rev-parse', '-q', '--verify', `refs/tags/${published.tag}`], { cwd: ROOT })
      .status !== 0
  )
    run(
      'git',
      [
        'fetch',
        '--no-tags',
        '--depth',
        '1',
        'origin',
        `refs/tags/${published.tag}:refs/tags/${published.tag}`,
      ],
      { cwd: ROOT },
    );
  const tagCommit = execFileSync('git', ['rev-parse', `${published.tag}^{commit}`], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();
  if (tagCommit !== published.commit)
    fail(`${published.tag} is ${tagCommit}, version-context.json records ${published.commit}`);
  const tagTree = join(work, `quartz-${published.tag}`);
  mkdirSync(tagTree);
  const archive = join(work, 'tag.tar');
  run(
    'git',
    [
      'archive',
      '-o',
      archive,
      published.commit,
      'cli',
      'packages/core/package.json',
      'packages/primitives/package.json',
      'packages/core/src',
      'packages/primitives/src',
    ],
    { cwd: ROOT },
  );
  run('tar', ['-xf', archive, '-C', tagTree]);
  const publishedApp = join(work, 'published app');
  scaffold(publishedApp);
  const publishedManifest = readFileSync(join(publishedApp, 'package.json'), 'utf8');
  run(
    'npm',
    [
      'install',
      '--no-save',
      '--no-audit',
      '--no-fund',
      `@quartz-headless/core@${published.version}`,
    ],
    { cwd: publishedApp },
  );
  r = cli(['add', 'accordion', 'dialog', 'resizable', '-o', dest], {
    bin: join(tagTree, 'cli/bin/quartz.js'),
    cwd: publishedApp,
  });
  process.stdout.write(r.stdout);
  if (r.status !== 0) fail(`${published.tag} CLI add exited ${r.status}\n${r.stderr}`);
  if (readFileSync(join(publishedApp, 'package.json'), 'utf8') !== publishedManifest)
    fail(`the ${published.tag} CLI modified package.json`);
  console.log(`→ ng build (published path: ${published.tag} source, Core ${published.version})`);
  run('npx', ['ng', 'build'], { cwd: publishedApp });

  const root = join(app, 'dist/browser');
  // Identity-verified server on an OS-assigned port (see static-server.mjs): readiness proves that the
  // address the browsers use reaches THIS build, not a foreign or orphaned server.
  server = await startVerifiedServer({ root });
  console.log(`→ serving ${root} at ${server.url} (verified)`);

  console.log('→ Playwright: copied components in a real browser');
  run(
    'pnpm',
    [
      'exec',
      'playwright',
      'test',
      '-c',
      'playwright.cli.config.ts',
      ...projects.flatMap((p) => ['--project', p]),
    ],
    {
      cwd: ROOT,
      env: { ...env, CONSUMER_BASE_URL: server.url },
    },
  );
  console.log('\n✓ cli-consumer passed');
} catch (error) {
  // Print unexpected failures (the child's own output is already on stdio). Harness `fail()` calls have
  // printed their message; a failed child process has printed its output.
  if (!error.printed && !error.status && !String(error.message).startsWith('cli-consumer'))
    console.error(error);
  process.exitCode = 1;
} finally {
  cleanup();
  if (opt('keep', false)) console.log(`(kept ${work})`);
  else rmSync(work, { recursive: true, force: true });
}
