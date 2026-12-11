'use strict';
/**
 * `quartz doctor` (0.34): report the installed environment of a consumer project, read-only.
 *
 * It answers the first questions of every integration report (docs/releases/BETA_ADOPTION_KIT.md
 * §Troubleshooting): which Node, Angular and Quartz versions are actually installed, whether they are a
 * combination Quartz declares support for, whether Core and Primitives are a matching pair, whether the
 * optional pieces the project uses are present, and whether the source deep-imports Quartz.
 *
 * It installs nothing, writes nothing and changes no configuration. Output is JSON on stdout
 * (`schema: quartz-doctor/1`); with `--human` it prints a summary. Exit code 0 when no check fails,
 * 1 when one does (warnings do not fail).
 */
const fs = require('fs');
const path = require('path');
const { findTargetProject, satisfies } = require('../core-compat');

const PACKAGES = [
  '@angular/core',
  '@angular/common',
  '@angular/forms',
  '@angular/platform-browser',
  '@angular/router',
  '@angular/ssr',
  '@angular/build',
  '@angular/cli',
  '@angular/compiler-cli',
  'typescript',
  'rxjs',
  'zone.js',
  '@quartz-headless/core',
  '@quartz-headless/primitives',
];
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Installed package.json, resolved like Node does from the project directory upwards. */
function installed(projectDir, name) {
  for (let dir = projectDir; ; dir = path.dirname(dir)) {
    const manifest = path.join(dir, 'node_modules', name, 'package.json');
    if (fs.existsSync(manifest)) return readJson(manifest);
    if (path.dirname(dir) === dir) return null;
  }
}

/** Source files that import a Quartz subpath other than the public entry points. */
function deepImports(projectDir, limit = 2000) {
  const found = [];
  const allowed = /^@quartz-headless\/(core|primitives|primitives\/forms)$/;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (found.length >= 20 || limit-- <= 0) return;
      if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === 'dist')
        continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|mts|js|mjs)$/.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        for (const m of text.matchAll(/from\s+['"](@quartz-headless\/[^'"]+)['"]/g))
          if (!allowed.test(m[1])) found.push(`${path.relative(projectDir, full)}: ${m[1]}`);
      }
    }
  };
  const src = path.join(projectDir, 'src');
  if (fs.existsSync(src)) walk(src);
  return found;
}

function diagnose(start = process.cwd(), { nodeVersion = process.version } = {}) {
  const projectDir =
    findTargetProject(start, path.resolve(__dirname, '../..')) ?? path.resolve(start);
  const versions = {};
  const manifests = {};
  for (const name of PACKAGES) {
    const pkg = installed(projectDir, name);
    versions[name] = pkg?.version ?? null;
    if (pkg) manifests[name] = pkg;
  }
  const checks = [];
  const check = (id, status, detail) => checks.push({ id, status, detail });
  const core = manifests['@quartz-headless/core'];
  const primitives = manifests['@quartz-headless/primitives'];
  const angular = versions['@angular/core'];

  if (!core)
    check('quartz-installed', 'fail', '@quartz-headless/core is not installed in this project');
  else check('quartz-installed', 'ok', `@quartz-headless/core ${core.version}`);

  // Angular inside the range Quartz declares (its own peerDependencies, not a hard-coded copy).
  for (const pkg of [core, primitives].filter(Boolean)) {
    for (const [peer, range] of Object.entries(pkg.peerDependencies ?? {})) {
      const optional = pkg.peerDependenciesMeta?.[peer]?.optional === true;
      const have = versions[peer] ?? installed(projectDir, peer)?.version ?? null;
      const id = `peer ${pkg.name} → ${peer}`;
      if (!have)
        check(
          id,
          optional ? 'ok' : 'fail',
          `${peer} not installed (requires ${range}${optional ? ', optional' : ''})`,
        );
      else if (!satisfies(have, range))
        check(id, 'fail', `${peer} ${have} does not satisfy ${range}`);
      else check(id, 'ok', `${peer} ${have} satisfies ${range}`);
    }
  }

  if (core && primitives)
    check(
      'quartz-lockstep',
      core.version === primitives.version ? 'ok' : 'fail',
      `core ${core.version}, primitives ${primitives.version} (Quartz releases both packages in lockstep)`,
    );

  // Angular's own Node requirement, from the installed @angular/core.
  const engines = manifests['@angular/core']?.engines?.node;
  if (engines)
    check(
      'node-for-angular',
      satisfies(nodeVersion, engines.replace(/\s+\|\|\s+/g, '||')) ? 'ok' : 'fail',
      `Node ${nodeVersion}; @angular/core ${angular} requires ${engines}`,
    );

  if (
    versions['@angular/core'] &&
    versions['@angular/forms'] &&
    versions['@angular/core'] !== versions['@angular/forms']
  )
    check(
      'angular-aligned',
      'warn',
      `@angular/core ${versions['@angular/core']} vs @angular/forms ${versions['@angular/forms']}`,
    );
  if (versions['zone.js'])
    check(
      'zoneless',
      'warn',
      `zone.js ${versions['zone.js']} is installed; Quartz targets zoneless applications`,
    );
  if (!versions['@angular/ssr'])
    check('ssr', 'ok', '@angular/ssr not installed (client-only application)');
  else check('ssr', 'ok', `@angular/ssr ${versions['@angular/ssr']}`);

  const deep = deepImports(projectDir);
  check(
    'public-entry-points',
    deep.length ? 'fail' : 'ok',
    deep.length ? deep : 'no deep imports in src/',
  );

  return {
    schema: 'quartz-doctor/1',
    project: path.basename(projectDir),
    node: nodeVersion,
    platform: `${process.platform}-${process.arch}`,
    versions,
    checks,
    ok: !checks.some((c) => c.status === 'fail'),
  };
}

function doctor(args) {
  const human = args.includes('--human');
  const dirIndex = args.findIndex((a) => a === '--project' || a === '-p');
  const start = dirIndex === -1 ? process.cwd() : args[dirIndex + 1];
  const report = diagnose(start);
  if (!human) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`\nQuartz doctor — ${report.project} (Node ${report.node}, ${report.platform})\n`);
    for (const [name, version] of Object.entries(report.versions))
      if (version) console.log(`  ${name.padEnd(30)} ${version}`);
    console.log('');
    for (const c of report.checks)
      console.log(
        `  ${c.status === 'ok' ? '✓' : c.status === 'warn' ? '!' : '✗'} ${c.id}: ${[].concat(c.detail).join('; ')}`,
      );
    console.log('');
  }
  return report.ok ? 0 : 1;
}

module.exports = { diagnose, doctor };
