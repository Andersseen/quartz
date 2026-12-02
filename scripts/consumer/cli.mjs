#!/usr/bin/env node
/**
 * CLI source-copy consumer (0.17): a fresh Angular app OUTSIDE the workspace receives Quartz source
 * through the real `quartz add` CLI, compiles with strict AOT against the installed Core peer and
 * is driven in Chromium/Firefox/WebKit.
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
const cli = (cliArgs) =>
  spawnSync('node', [join(ROOT, 'cli/bin/quartz.js'), ...cliArgs], { cwd: app, encoding: 'utf8' });

try {
  const coreTarball = resolveTarballs(work).core;

  mkdirSync(app, { recursive: true });
  cpSync(join(ROOT, 'consumer/cli-app'), app, {
    recursive: true,
    filter: (s) => !/node_modules|\/dist(\/|$)/.test(s),
  });
  const fx = join(ROOT, 'consumer/fixtures', fixture);
  cpSync(join(fx, 'package.json'), join(app, 'package.json'));
  cpSync(join(fx, 'package-lock.json'), join(app, 'package-lock.json'));
  console.log('→ npm ci (Angular toolchain from the fixture lockfile)');
  run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: app });
  console.log('→ install the Core peer from its tarball');
  run('npm', ['install', '--no-save', '--no-audit', '--no-fund', coreTarball], { cwd: app });

  const dest = 'src/app/quartz sources';
  console.log('→ quartz add (fresh directory, path with spaces)');
  let r = cli(['add', 'accordion', 'dialog', 'resizable', '-o', dest]);
  process.stdout.write(r.stdout);
  if (r.status !== 0) fail(`fresh add exited ${r.status}\n${r.stderr}`);
  if (!/npm install @quartz-headless\/core/.test(r.stdout)) fail('missing peer-dependency notice');

  console.log('→ quartz add again (existing directory): must be a clean no-op');
  r = cli(['add', 'accordion', 'dialog', 'resizable', '-o', dest]);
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
