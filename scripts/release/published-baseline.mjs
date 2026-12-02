#!/usr/bin/env node
/**
 * Build an API-guard baseline from the packages that are ACTUALLY on npm (0.28).
 *
 * The committed snapshots in docs/api/snapshots describe this repository's last accepted state,
 * not what consumers installed. This tool downloads the published tarballs with read-only registry
 * operations (`npm pack`), verifies their integrity against the registry, extracts them into a
 * fresh directory and describes their public surface with the SAME describer the guard uses, so
 * `node scripts/api-guard.js --baseline <out>` compares the current build against what shipped.
 *
 * Usage: node scripts/release/published-baseline.mjs --version 0.16.0 --out <empty dir>
 *        node scripts/release/published-baseline.mjs --version 0.16.0 --tarballs <dir> --out <dir>
 *
 * Nothing is published or modified on the registry. Extracted files are only read as data.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const PACKAGES = ['core', 'primitives'];

const integrityOf = (file) =>
  `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

function npm(args, cwd) {
  return execFileSync('npm', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function main() {
  const version = arg('--version');
  const out = arg('--out');
  if (!version || !out) throw new Error('usage: --version <x.y.z> --out <empty directory>');
  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  if (readdirSync(outDir).length)
    throw new Error(`${outDir} is not empty; use a fresh directory for downloaded artifacts`);

  const tarballDir = arg('--tarballs') ? resolve(arg('--tarballs')) : join(outDir, 'tarballs');
  mkdirSync(tarballDir, { recursive: true });
  const report = { version, packages: {} };

  for (const key of PACKAGES) {
    const spec = `@quartz-headless/${key}@${version}`;
    const meta = JSON.parse(npm(['view', spec, '--json']));
    const registryIntegrity = meta.dist?.integrity;
    if (!registryIntegrity) throw new Error(`${spec}: registry did not report an integrity`);
    if (!arg('--tarballs')) npm(['pack', spec, '--pack-destination', tarballDir], tarballDir);
    const file = join(tarballDir, `quartz-headless-${key}-${version}.tgz`);
    if (!existsSync(file)) throw new Error(`missing tarball ${file}`);
    const integrity = integrityOf(file);
    if (integrity !== registryIntegrity)
      throw new Error(`${spec}: tarball integrity ${integrity} != registry ${registryIntegrity}`);
    const dest = join(outDir, 'x', key);
    mkdirSync(dest, { recursive: true });
    execFileSync('tar', ['xzf', file, '-C', dest]);
    const manifest = JSON.parse(readFileSync(join(dest, 'package/package.json'), 'utf8'));
    report.packages[key] = {
      name: manifest.name,
      version: manifest.version,
      integrity,
      shasum: meta.dist.shasum,
      peerDependencies: manifest.peerDependencies,
      peerDependenciesMeta: manifest.peerDependenciesMeta ?? {},
      exports: Object.keys(manifest.exports ?? {}),
      distTags: undefined,
    };
  }
  const tags = JSON.parse(npm(['view', '@quartz-headless/core', 'dist-tags', '--json']));
  for (const key of PACKAGES) report.packages[key].distTags = tags;

  // Resolve Angular, rxjs and tslib from this checkout, and Core from the downloaded 0.x tarball,
  // so the DEFAULT_* values come from the published code and not from the working tree.
  const nm = join(outDir, 'x/node_modules');
  mkdirSync(join(nm, '@quartz-headless'), { recursive: true });
  for (const dep of ['@angular', 'rxjs', 'tslib'])
    symlinkSync(join(ROOT, 'node_modules', dep), join(nm, dep));
  symlinkSync(join(outDir, 'x/core/package'), join(nm, '@quartz-headless/core'));
  symlinkSync(join(outDir, 'x/primitives/package'), join(nm, '@quartz-headless/primitives'));

  const guard = require('../api-guard.js');
  const snapshotDir = join(outDir, 'snapshots');
  mkdirSync(snapshotDir);
  const surfaces = {
    core: ['core', 'quartz-headless-core'],
    primitives: ['primitives', 'quartz-headless-primitives'],
    'primitives-forms': ['primitives', 'quartz-headless-primitives-forms'],
  };
  for (const [name, [pkg, entry]] of Object.entries(surfaces)) {
    const base = join(outDir, 'x', pkg, 'package');
    const snapshot = {
      exports: guard.describeExports(join(base, `types/${entry}.d.ts`)),
      defaults: guard.describeDefaults(join(base, `fesm2022/${entry}.mjs`)),
    };
    writeFileSync(join(snapshotDir, `${name}.json`), JSON.stringify(snapshot, null, 2) + '\n');
    console.log(`✓ ${name}: ${Object.keys(snapshot.exports).length} exports`);
  }
  writeFileSync(join(outDir, 'published.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`✓ baseline for ${version} written to ${snapshotDir}`);
}

try {
  main();
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exit(1);
}
