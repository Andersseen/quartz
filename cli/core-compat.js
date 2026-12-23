'use strict';

/**
 * Core compatibility for copied Primitives source (0.33).
 *
 * `quartz add` copies source from THIS checkout, but copied Primitives import an INSTALLED
 * `@quartz-headless/core`. Source from `main` (the unreleased candidate) can import Core exports the
 * published Core does not have (e.g. `QzIdGenerator` is not in 0.16.0), which only fails later, at
 * `ng build`. This module decides, before anything is written:
 *
 *  - which Core version range the copied source requires: the Primitives package's own peer range
 *    in this checkout (the same range npm enforces for the package);
 *  - whether that range is published on npm (docs/api/version-context.json; no network access);
 *  - what the target project has (installed `node_modules/@quartz-headless/core`, else declared);
 *  - which imported Core exports are missing from that version, when a declaration baseline for it
 *    exists (docs/api/baselines/<v>/core.json, or the checkout's own snapshot).
 *
 * It never edits the target's package.json and never installs anything.
 */
const fs = require('fs');
const path = require('path');

const CHECKOUT = path.resolve(__dirname, '..');
const CORE = '@quartz-headless/core';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function checkoutVersions(root = CHECKOUT) {
  const primitives = readJson(path.join(root, 'packages/primitives/package.json'));
  const core = readJson(path.join(root, 'packages/core/package.json'));
  let published = null;
  const contextFile = path.join(root, 'docs/api/version-context.json');
  if (fs.existsSync(contextFile)) published = readJson(contextFile).published?.version ?? null;
  return {
    sourceVersion: primitives.version,
    coreVersion: core.version,
    requiredRange: primitives.peerDependencies?.[CORE] ?? `^${core.version}`,
    published,
  };
}

// ── Minimal semver for the ranges Quartz uses (x.y.z, ^x.y.z, ~x.y.z, >=x.y.z, ||) ─────────────────
const parse = (v) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(v).trim());
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? null } : null;
};
const compare = (a, b) =>
  a.major - b.major ||
  a.minor - b.minor ||
  a.patch - b.patch ||
  (a.pre === b.pre ? 0 : a.pre === null ? 1 : b.pre === null ? -1 : a.pre < b.pre ? -1 : 1);

function satisfiesOne(version, range) {
  const v = parse(version);
  const r = range.trim();
  if (!v) return false;
  if (r === '*' || r === '') return true;
  const op = /^(\^|~|>=|=)?\s*(.+)$/.exec(r);
  const base = parse(op[2]);
  if (!base) return false;
  if (
    v.pre &&
    !(base.pre && v.major === base.major && v.minor === base.minor && v.patch === base.patch)
  )
    return false; // prereleases only match a range naming the same version (npm semantics)
  if (compare(v, base) < 0) return false;
  switch (op[1]) {
    case '>=':
      return true;
    case '~':
      return v.major === base.major && v.minor === base.minor;
    case '^':
      if (base.major > 0) return v.major === base.major;
      if (base.minor > 0) return v.major === 0 && v.minor === base.minor;
      return v.major === 0 && v.minor === 0 && v.patch === base.patch;
    default:
      return compare(v, base) === 0;
  }
}

function satisfies(version, range) {
  return String(range)
    .split('||')
    .some((part) => satisfiesOne(version, part));
}

/** The lowest version a declared spec allows (`^0.16.0` → `0.16.0`), or null when it is not semver. */
function minVersion(spec) {
  const first = String(spec).split('||')[0].trim();
  const m = /^(?:\^|~|>=|=)?\s*(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(first);
  return m ? m[1].replace(/^v/, '') : null;
}

/** Names imported (or re-exported) from `@quartz-headless/core` by one source file. */
function coreImports(source) {
  const names = new Set();
  const re = /(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]@quartz-headless\/core['"]/g;
  let match;
  while ((match = re.exec(source)) !== null)
    for (const raw of match[1].split(',')) {
      const name = raw
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        .trim();
      if (name) names.add(name);
    }
  return names;
}

/** Nearest directory at or above `start` with a package.json, excluding this Quartz checkout. */
function findTargetProject(start, root = CHECKOUT) {
  let dir = path.resolve(start);
  while (!fs.existsSync(dir)) dir = path.dirname(dir);
  for (;;) {
    if (dir === path.resolve(root)) return null;
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** What the project has: an installed version (Node resolution from the project), else its declaration. */
function projectCore(projectDir) {
  for (let dir = projectDir; ; dir = path.dirname(dir)) {
    const manifest = path.join(dir, 'node_modules', CORE, 'package.json');
    if (fs.existsSync(manifest)) return { installed: readJson(manifest).version, at: manifest };
    if (path.dirname(dir) === dir) break;
  }
  const pkg = readJson(path.join(projectDir, 'package.json'));
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies'])
    if (pkg[field]?.[CORE]) return { declared: pkg[field][CORE], field };
  return {};
}

/** Exported names of one Core version, when the checkout has evidence for it; otherwise null. */
function coreExportsOf(version, root = CHECKOUT) {
  const versions = checkoutVersions(root);
  const file =
    version === versions.coreVersion
      ? path.join(root, 'docs/api/snapshots/core.json')
      : path.join(root, `docs/api/baselines/${version}/core.json`);
  return fs.existsSync(file) ? new Set(Object.keys(readJson(file).exports)) : null;
}

/**
 * Assess one planned installation. `files` are the plan's files ({ component, src, content, layer }).
 * Returns { needed, required, project, core, missing, verdict, lines } where verdict is one of
 * 'not-needed' | 'compatible' | 'incompatible' | 'unverified' | 'absent'.
 */
function assessCore(files, { outputDir, root = CHECKOUT } = {}) {
  const needed = new Map();
  for (const file of files) {
    if (file.layer !== 'primitives' || !file.src.endsWith('.ts')) continue;
    for (const name of coreImports(file.content.toString('utf8'))) {
      if (!needed.has(name)) needed.set(name, new Set());
      needed.get(name).add(file.component);
    }
  }
  const versions = checkoutVersions(root);
  const required = versions.requiredRange;
  const result = { needed, required, versions, missing: [], lines: [] };
  if (!needed.size) return { ...result, verdict: 'not-needed' };

  const project = findTargetProject(outputDir, root);
  result.project = project;
  const core = project ? projectCore(project) : {};
  result.core = core;
  const have = core.installed ?? (core.declared ? minVersion(core.declared) : null);
  const requiredOnNpm = versions.published ? satisfies(versions.published, required) : null;

  const requirement = () => {
    if (requiredOnNpm)
      return [
        `   Requires: npm install ${CORE}@${required} (peer of the copied Primitives source)`,
      ];
    return [
      `   Requires ${CORE}@${required}. That version is NOT on npm yet (npm latest: ${versions.published ?? 'unknown'}).`,
      `   This source comes from a checkout of the unreleased ${versions.sourceVersion} candidate. Either:`,
      `     • copy the published source instead: git checkout v${versions.published} && node cli/bin/quartz.js add …`,
      `       then npm install ${CORE}@${versions.published}`,
      `     • or evaluate the candidate: install the verified ${CORE} candidate tarball`,
      `       (and, if you also use npm Primitives, its candidate tarball too, never a mix with ${versions.published}),`,
      `       see https://quartz-headless.andersseen.dev/docs/reference/versions#evaluating-the-candidate`,
      `   Do not use --force or --legacy-peer-deps to get past the peer range.`,
    ];
  };

  if (!have) {
    result.verdict = 'absent';
    result.lines.push(
      core.declared
        ? `ⓘ  ${CORE} is declared as "${core.declared}" in ${path.join(project, 'package.json')} and cannot be checked (not installed, not a semver range).`
        : project
          ? `ⓘ  ${CORE} is not installed in ${project}.`
          : `ⓘ  No package.json found above ${outputDir}: cannot check the installed ${CORE}.`,
      ...requirement(),
    );
    return result;
  }
  const source = core.installed ? `installed ${have}` : `declared ${core.declared}`;
  if (satisfies(have, required)) {
    result.verdict = 'compatible';
    result.lines.push(`✓  ${CORE} ${source}: matches ${required} required by the copied source.`);
    return result;
  }
  const known = coreExportsOf(have, root);
  result.missing = known ? [...needed.keys()].filter((name) => !known.has(name)).sort() : [];
  if (result.missing.length) {
    result.verdict = 'incompatible';
    result.lines.push(
      `${CORE} ${source} does not export what the copied source imports:`,
      ...result.missing.map(
        (name) => `     ${name} (used by ${[...needed.get(name)].sort().join(', ')})`,
      ),
      `   The copied source requires ${CORE}@${required}; it would not compile against ${have}.`,
      ...requirement().map((line) => line.replace(/^ {3}/, '   ')),
      `   Nothing was written. Use --dry-run to inspect the plan.`,
    );
    return result;
  }
  result.verdict = 'unverified';
  result.lines.push(
    `⚠  ${CORE} ${source} is outside ${required}, the range the copied source is written for.`,
    known
      ? `   Every imported Core export exists in ${have}, but behaviour can differ: this pairing is not verified.`
      : `   There is no declaration record for ${have} in this checkout: the pairing is not verified.`,
    ...requirement(),
  );
  return result;
}

module.exports = {
  assessCore,
  checkoutVersions,
  coreExportsOf,
  coreImports,
  findTargetProject,
  minVersion,
  projectCore,
  satisfies,
};
