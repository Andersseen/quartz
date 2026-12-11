#!/usr/bin/env node
/**
 * First-use adoption harness (0.33): what an external developer gets when they follow the website.
 *
 * A disposable Angular application OUTSIDE the workspace (scaffold copied from consumer/app at run
 * time; the reviewed consumer application itself is never modified) installs Quartz exactly as the
 * docs say, compiles the documented examples (examples/manifest.json, the same files the website
 * shows through `::source`) with strict AOT + SSR, and drives them in real browsers.
 *
 *   --artifact published   `@quartz-headless/*@<published>` from the npm REGISTRY. Integrity must equal
 *                          docs/api/baselines/<published>/published.json; installed files must equal the
 *                          registry tarball.
 *   --artifact candidate   the verified candidate tarballs (QUARTZ_RELEASE_ARTIFACTS or the built dist).
 *   --scenario core-only   installs ONLY @quartz-headless/core and removes @angular/forms: proves neither
 *                          Primitives nor Forms is needed for Core.
 *   --scenario full        Core + Primitives; examples, recipes and the playground Component examples
 *                          whose disposition allows this artifact.
 *
 * Never --force, never --legacy-peer-deps, no .npmrc, no path aliases, no deep imports, no patches.
 * With --artifact published --scenario full the candidate-only examples are also built and MUST fail
 * to compile: that is the package evidence behind the "candidate only" labels.
 *
 * Usage: node scripts/consumer/adoption.mjs [--artifact published|candidate] [--scenario full|core-only]
 *        [--fixture angular-21.2] [--project chromium,firefox,webkit] [--consumer-node PATH] [--keep]
 * This is internal verification. It is not an external adopter and never counts as one.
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
import { buildFromRegistry, writeFixtures, verifyFixtures } from './playground-fixtures.mjs';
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
const artifact = String(flag('artifact', 'published'));
const scenario = String(flag('scenario', 'full'));
const fixture = String(flag('fixture', 'angular-21.2'));
const projects = String(flag('project', 'chromium')).split(',');
const keep = flag('keep', false) || process.env['KEEP_CONSUMER_WORKDIR'];
const label = `adoption(${artifact}/${scenario}/${fixture})`;

const fail = (message) => {
  console.error(`\n✗ ${label}: ${message}\n`);
  process.exitCode = 1;
  throw Object.assign(new Error(message), { printed: true });
};

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const sri = (file) => `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;

/** Examples (manifest) included for one artifact and scenario. Exported for the unit test. */
export function selectExamples(manifest, { artifact: a, scenario: s }) {
  return manifest.examples.filter((e) => e.artifacts.includes(a) && e.scenarios.includes(s));
}

/** Generated application shell: one lazy route per example plus a home page. */
export function renderShell(examples, playgroundVariants = []) {
  const routes = examples
    .map(
      (e) =>
        `  { path: '${e.id}', loadComponent: () => import('./examples/${e.file.replace(/\.ts$/, '')}').then((m) => m.${e.className}) },`,
    )
    .join('\n');
  const playgroundRoute = playgroundVariants.length
    ? `  { path: 'playgrounds', loadComponent: () => import('./playgrounds/hosts').then((m) => m.PlaygroundHosts) },\n`
    : '';
  const links = [
    ...examples.map((e) => `<a routerLink="/${e.id}">${e.id}</a>`),
    ...(playgroundVariants.length ? ['<a routerLink="/playgrounds">playgrounds</a>'] : []),
  ].join('\n      ');
  return {
    'app.routes.ts': `import type { Routes } from '@angular/router';
import { Home } from './home';

export const routes: Routes = [
  { path: '', component: Home },
${routes}
${playgroundRoute}];
`,
    'home.ts': `import { Component } from '@angular/core';

@Component({ selector: 'app-home', template: '<h1>Adoption examples</h1>' })
export class Home {}
`,
    'app.ts': `import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: \`
    <nav aria-label="Examples" class="adoption-nav">
      <a routerLink="/">Home</a>
      ${links}
    </nav>
    <router-outlet />
  \`,
})
export class App {}
`,
  };
}

/**
 * Host component for the generated playground Component examples allowed for this artifact.
 * Default and representative variants of one family share a selector, so each one is rendered
 * through NgComponentOutlet: two components with the same selector in one template would both
 * match the element.
 */
function renderPlaygroundHosts(variants) {
  const imports = variants
    .map((v, i) => `import { ${v.className} as Example${i} } from './${v.file.replace(/\.ts$/, '')}';`)
    .join('\n');
  return `import { Component } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
${imports}

@Component({
  selector: 'app-playground-hosts',
  imports: [NgComponentOutlet],
  template: \`${variants
    .map(
      (v, i) =>
        `<section data-family="${v.family}" data-variant="${v.variant}"><ng-container *ngComponentOutlet="examples[${i}]" /></section>`,
    )
    .join('\n')}\`,
})
export class PlaygroundHosts {
  protected readonly examples = [${variants.map((_, i) => `Example${i}`).join(', ')}];
}
`;
}

async function main() {
  if (!['published', 'candidate'].includes(artifact)) fail(`unknown --artifact ${artifact}`);
  if (!['full', 'core-only'].includes(scenario)) fail(`unknown --scenario ${scenario}`);
  assertRepositoryToolchain('The adoption harness (scripts/consumer/adoption.mjs)');
  const fixtureDir = join(ROOT, 'consumer/fixtures', fixture);
  if (!existsSync(join(fixtureDir, 'package.json'))) fail(`unknown fixture ${fixture}`);
  const context = readJson(join(ROOT, 'docs/api/version-context.json'));
  const publishedVersion = context.published.version;
  const published = readJson(
    join(ROOT, `docs/api/baselines/${publishedVersion}/published.json`),
  ).packages;
  const angularMajor = Number(
    /(\d+)\./.exec(readJson(join(fixtureDir, 'package.json')).dependencies['@angular/core'])[1],
  );
  const peerAngular = published.core.peerDependencies['@angular/core'];
  if (artifact === 'published' && !new RegExp(`^\\^${angularMajor}\\.`).test(peerAngular))
    fail(
      `the published ${publishedVersion} declares @angular/core ${peerAngular}; Angular ${angularMajor} cannot install it without --force. Use --artifact candidate for this fixture.`,
    );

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
  for (const name of Object.keys(consumerEnv))
    if (/^npm_config_(legacy_peer_deps|force|strict_peer_deps)$/i.test(name))
      delete consumerEnv[name];
  const npmBin = join(dirname(consumerNode), process.platform === 'win32' ? 'npm.cmd' : 'npm');
  const npmCmd = existsSync(npmBin) ? npmBin : 'npm';

  const work = mkdtempSync(join(tmpdir(), `quartz-adoption-${artifact}-${scenario}-`));
  const app = join(work, 'my app');
  const npm = (npmArgs, opts = {}) =>
    execFileSync(npmCmd, npmArgs, { cwd: app, env: consumerEnv, stdio: 'inherit', ...opts });
  const report = {
    artifact,
    scenario,
    fixture,
    published: publishedVersion,
    candidate: context.candidate?.version ?? null,
    checks: [],
  };
  const ok = (name, detail = '') => {
    report.checks.push({ name, detail });
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
  };
  let server;
  const stop = () => {
    server?.stop();
    server = undefined;
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(signal, () => {
      stop();
      process.exit(130);
    });
  process.on('exit', stop);

  try {
    report.node = execFileSync(consumerNode, ['-p', 'process.version'], {
      encoding: 'utf8',
    }).trim();
    // ── Application scaffold (copied; consumer/app is not modified) ─────────────
    console.log(`→ assembling a fresh application in ${app} (consumer Node ${report.node})`);
    const scaffold = join(ROOT, 'consumer/app');
    mkdirSync(join(app, 'src/app'), { recursive: true });
    for (const file of [
      'angular.json',
      'tsconfig.json',
      'tsconfig.app.json',
      'serve.mjs',
      'src/index.html',
      'src/main.server.ts',
      'src/server.ts',
      'src/styles.css',
      'src/app/app.config.ts',
      'src/app/app.config.server.ts',
      'src/app/app.routes.server.ts',
    ])
      cpSync(join(scaffold, file), join(app, file));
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
    if (existsSync(join(app, '.npmrc'))) fail('no .npmrc may be used');

    const packages = scenario === 'core-only' ? ['core'] : ['core', 'primitives'];
    if (scenario === 'core-only') {
      console.log('→ removing @angular/forms: Core must not need it');
      npm(['uninstall', '--no-audit', '--no-fund', '@angular/forms']);
      if (existsSync(join(app, 'node_modules/@angular/forms')))
        fail('@angular/forms is still installed (a dependency requires it)');
      ok('Angular Forms absent', 'uninstalled from the application');
    }

    // ── Install Quartz exactly as documented ────────────────────────────────────
    const expectedIntegrity = {};
    let tarballs;
    if (artifact === 'published') {
      const specs = packages.map((k) => `@quartz-headless/${k}@${publishedVersion}`);
      console.log(`→ npm install --save-exact ${specs.join(' ')} (registry)`);
      npm(['install', '--save-exact', '--no-audit', '--no-fund', ...specs]);
      for (const k of packages) expectedIntegrity[k] = published[k].integrity;
    } else {
      tarballs = resolveTarballs(work);
      console.log(`→ npm install candidate tarballs (${tarballs.source})`);
      npm(['install', '--no-audit', '--no-fund', ...packages.map((k) => tarballs[k])]);
      for (const k of packages) expectedIntegrity[k] = sri(tarballs[k]);
    }
    const lock = readJson(join(app, 'package-lock.json'));
    const installed = {};
    for (const k of packages) {
      const entry = lock.packages[`node_modules/@quartz-headless/${k}`];
      if (!entry) fail(`@quartz-headless/${k} is not in the lockfile`);
      if (entry.integrity !== expectedIntegrity[k])
        fail(`@quartz-headless/${k}: lockfile integrity ${entry.integrity} is not the ${artifact}`);
      installed[k] = entry.version;
    }
    npm(['ls', ...packages.map((k) => `@quartz-headless/${k}`)], { stdio: 'pipe' });
    report.installed = installed;
    ok(
      `${artifact} packages installed`,
      `${packages.map((k) => `${k}@${installed[k]}`).join(', ')}; integrity verified; npm ls clean`,
    );
    if (scenario === 'core-only') {
      if (existsSync(join(app, 'node_modules/@quartz-headless/primitives')))
        fail('@quartz-headless/primitives was installed for a Core-only application');
      ok('Primitives absent', 'Core resolves on its own');
    }

    // Installed files equal the tarball they came from (no local patches).
    for (const k of packages) {
      const extracted = join(work, `extract-${k}`);
      mkdirSync(extracted);
      let tgz = tarballs?.[k];
      if (!tgz) {
        const out = execFileSync(
          npmCmd,
          [
            'pack',
            `@quartz-headless/${k}@${publishedVersion}`,
            '--json',
            '--pack-destination',
            work,
          ],
          { cwd: work, env: consumerEnv, encoding: 'utf8' },
        );
        tgz = join(work, JSON.parse(out)[0].filename);
        if (sri(tgz) !== published[k].integrity) fail(`registry tarball for ${k} has another hash`);
      }
      execFileSync('tar', ['xzf', tgz, '-C', extracted]);
      const tree = (dir) => {
        const out = {};
        const walk = (d) => {
          for (const name of readdirSync(d).sort()) {
            const p = join(d, name);
            if (statSync(p).isDirectory()) walk(p);
            else out[relative(dir, p)] = sha256(p);
          }
        };
        walk(dir);
        return out;
      };
      const expected = tree(join(extracted, 'package'));
      const actual = tree(join(app, `node_modules/@quartz-headless/${k}`));
      const drift = Object.keys({ ...expected, ...actual }).filter(
        (f) => expected[f] !== actual[f] && f !== 'package.json',
      );
      if (drift.length) fail(`installed @quartz-headless/${k} differs from its tarball: ${drift}`);
    }
    ok('installed packages are byte-identical to their tarballs', packages.join(', '));

    // ── Examples (the files the website shows) ──────────────────────────────────
    const manifest = readJson(join(ROOT, 'examples/manifest.json'));
    const examples = selectExamples(manifest, { artifact, scenario });
    if (!examples.length) fail('no example applies to this artifact and scenario');
    for (const e of examples)
      cpSync(join(ROOT, 'examples', e.file), join(app, 'src/app/examples', e.file));

    let playgroundVariants = [];
    if (scenario === 'full') {
      const generated = join(work, 'playground-fixtures');
      writeFixtures(await buildFromRegistry(), generated);
      const fixtureManifest = verifyFixtures(generated);
      const allowed = artifact === 'published' ? ['published'] : ['published', 'candidate'];
      playgroundVariants = fixtureManifest.variants.filter((v) => allowed.includes(v.compatibility));
      const skipped = fixtureManifest.variants.filter((v) => !allowed.includes(v.compatibility));
      for (const v of playgroundVariants)
        cpSync(join(generated, v.file), join(app, 'src/app/playgrounds', v.file));
      writeFileSync(
        join(app, 'src/app/playgrounds/hosts.ts'),
        renderPlaygroundHosts(playgroundVariants),
      );
      ok(
        'playground Component examples selected by disposition',
        `${playgroundVariants.length} compiled, ${skipped.length} not advertised for ${artifact}`,
      );
      report.playgrounds = {
        compiled: playgroundVariants.map((v) => `${v.family}/${v.variant}`),
        skipped: skipped.map((v) => `${v.family}/${v.variant} (${v.compatibility})`),
      };
    }
    for (const [name, text] of Object.entries(renderShell(examples, playgroundVariants)))
      writeFileSync(join(app, 'src/app', name), text);
    report.examples = examples.map((e) => e.id);

    const deepImport = /from\s+['"]@quartz-headless\/(?:core|primitives)\/(?!forms['"])[^'"]*['"]/;
    const sources = (dir) =>
      readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? sources(p) : /\.ts$/.test(name) ? [p] : [];
      });
    const offenders = sources(join(app, 'src')).filter((f) =>
      deepImport.test(readFileSync(f, 'utf8')),
    );
    if (offenders.length) fail(`unsupported deep imports: ${offenders.join(', ')}`);
    const tsconfig = readFileSync(join(app, 'tsconfig.json'), 'utf8');
    if (/"paths"/.test(tsconfig)) fail('the application must not alias Quartz with tsconfig paths');
    ok('public imports only', 'no deep imports, no path aliases');

    const build = (what) => {
      console.log(`→ ng build (${what}: production, strict AOT, strictTemplates, SSR)`);
      rmSync(join(app, 'dist'), { recursive: true, force: true });
      rmSync(join(app, '.angular'), { recursive: true, force: true });
      return spawnSync(
        consumerNode,
        [join(app, 'node_modules/@angular/cli/bin/ng.js'), 'build', '--configuration', 'production'],
        { cwd: app, env: consumerEnv, encoding: 'utf8' },
      );
    };

    // Package evidence for the "candidate only" labels: they must NOT compile on the published version.
    if (artifact === 'published' && scenario === 'full') {
      const candidateOnly = manifest.examples.filter(
        (e) => !e.artifacts.includes('published') && e.scenarios.includes('full'),
      );
      for (const e of candidateOnly) {
        cpSync(join(ROOT, 'examples', e.file), join(app, 'src/app/examples', e.file));
        const shell = renderShell([...examples, e], playgroundVariants);
        writeFileSync(join(app, 'src/app/app.routes.ts'), shell['app.routes.ts']);
        const r = build(`negative: ${e.id} on ${publishedVersion}`);
        const text = `${r.stdout}\n${r.stderr}`;
        if (r.status === 0)
          fail(`${e.id} is labelled candidate-only but compiles against ${publishedVersion}`);
        if (!/has no exported member|is not a known|Can't bind|does not exist/.test(text))
          fail(`${e.id} failed for an unrelated reason:\n${text.slice(-1500)}`);
        rmSync(join(app, 'src/app/examples', e.file));
        ok(
          `candidate-only example rejected by ${publishedVersion}`,
          `${e.id}: ${(/TS\d+: [^\n]+|NG\d+: [^\n]+/.exec(text) ?? ['compile error'])[0].slice(0, 160)}`,
        );
      }
      for (const [name, text] of Object.entries(renderShell(examples, playgroundVariants)))
        writeFileSync(join(app, 'src/app', name), text);
    }

    const result = build('documented examples');
    process.stdout.write(result.stdout.slice(-2000));
    if (result.status !== 0)
      fail(`ng build failed:\n${`${result.stdout}\n${result.stderr}`.slice(-6000)}`);
    ok(
      'strict AOT + SSR build',
      `${examples.length} examples${playgroundVariants.length ? ` + ${playgroundVariants.length} playground variants` : ''}`,
    );

    // ── Browser behaviour ────────────────────────────────────────────────────────
    server = await startVerifiedServer({
      root: join(app, 'dist/browser'),
      launch: (port) => ({
        command: consumerNode,
        args: ['serve.mjs', 'dist'],
        cwd: app,
        env: { ...consumerEnv, PORT: String(port), NG_ALLOWED_HOSTS: '127.0.0.1,localhost' },
      }),
    });
    console.log(`→ serving the SSR build at ${server.url} (identity verified)`);
    const out = join(work, 'e2e.json');
    const run = spawnSync(
      'pnpm',
      [
        'exec',
        'playwright',
        'test',
        '-c',
        'playwright.adoption.config.ts',
        ...projects.flatMap((p) => ['--project', p]),
      ],
      {
        cwd: ROOT,
        stdio: ['ignore', 'inherit', 'inherit'],
        env: {
          ...process.env,
          CONSUMER_BASE_URL: server.url,
          ADOPTION_ARTIFACT: artifact,
          ADOPTION_SCENARIO: scenario,
          ADOPTION_EXAMPLES: examples.map((e) => e.id).join(','),
          ADOPTION_PLAYGROUNDS: playgroundVariants.length ? '1' : '',
          PLAYWRIGHT_JSON_OUTPUT_NAME: out,
        },
      },
    );
    const json = existsSync(out) ? readJson(out) : undefined;
    report.browser = { projects, stats: json?.stats };
    if (run.status !== 0) fail('browser flows failed (see the Playwright output above)');
    ok(
      'browser flows',
      `${json?.stats?.expected ?? '?'} passed, ${json?.stats?.skipped ?? 0} skipped (${projects.join(', ')})`,
    );

    mkdirSync(join(ROOT, 'consumer/results'), { recursive: true });
    writeFileSync(
      join(ROOT, 'consumer/results', `adoption-${artifact}-${scenario}-${fixture}.json`),
      JSON.stringify(report, null, 2) + '\n',
    );
    console.log(`\n✓ ${label} passed (${report.checks.length} checks)`);
  } catch (error) {
    process.exitCode = 1;
    if (!error.printed) console.error(error);
  } finally {
    stop();
    if (keep) console.log(`(kept ${work})`);
    else rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
