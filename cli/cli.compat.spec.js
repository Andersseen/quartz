import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { assessCore, checkoutVersions, coreImports, minVersion, satisfies } from './core-compat.js';

/**
 * Core compatibility of copied Primitives source (0.33). The source comes from this checkout, which
 * may be ahead of npm; the target project installs Core from npm. These tests build
 * synthetic target projects (a package.json and, where relevant, a node_modules Core manifest) and
 * run the real CLI binary against them.
 */
const BIN = path.resolve(__dirname, 'bin/quartz.js');
const versions = checkoutVersions();
const PUBLISHED = versions.published;
const INCOMPATIBLE = '0.16.0';
// An earlier release: outside the checkout's Core range, but still exporting what pagination imports.
const EARLIER = '0.19.0';
const CANDIDATE = versions.coreVersion;
const candidateUnpublished = !satisfies(PUBLISHED, versions.requiredRange);

function quartz(cwd, ...args) {
  return spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8' });
}

function project(root, { installed, declared } = {}) {
  fs.mkdirSync(root, { recursive: true });
  const pkg = { name: 'consumer', private: true, dependencies: {} };
  if (declared) pkg.dependencies['@quartz-headless/core'] = declared;
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg, null, 2));
  if (installed) {
    const dir = path.join(root, 'node_modules/@quartz-headless/core');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ name: '@quartz-headless/core', version: installed }),
    );
  }
  return root;
}

const listed = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);

describe('CLI Core compatibility — quartz add', () => {
  let tmp;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quartz-cli-compat-'));
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('the checkout source requires the candidate Core range', () => {
    expect(versions.requiredRange).toBe(`^${CANDIDATE}`);
    expect(PUBLISHED).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('candidate source + Core missing required exports: refuses, names the missing exports, writes nothing', () => {
    const app = project(path.join(tmp, 'app'), { installed: INCOMPATIBLE });
    const before = fs.readFileSync(path.join(app, 'package.json'), 'utf8');
    const r = quartz(app, 'add', 'navigation-menu', 'pagination', 'tabs', '-o', 'src/ui');
    expect(r.status).toBe(7);
    expect(r.stderr).toContain('E_CORE_INCOMPATIBLE');
    expect(r.stderr).toContain(`installed ${INCOMPATIBLE} does not export`);
    expect(r.stderr).toMatch(/QzIdGenerator \(used by navigation-menu, tabs\)/);
    expect(r.stderr).not.toMatch(/used by [^)]*pagination/); // pagination imports nothing missing
    // Point back to the published tag only while this checkout is ahead of npm.
    expect(r.stderr).toContain(
      candidateUnpublished
        ? `git checkout v${PUBLISHED}`
        : `npm install @quartz-headless/core@^${CANDIDATE}`,
    );
    expect(r.stderr).toContain('Nothing was written');
    expect(listed(path.join(app, 'src/ui'))).toEqual([]);
    expect(fs.readFileSync(path.join(app, 'package.json'), 'utf8')).toBe(before);
    expect(fs.existsSync(path.join(app, 'package-lock.json'))).toBe(false);
  });

  it('a declared (not installed) incompatible range is checked the same way', () => {
    const app = project(path.join(tmp, 'app'), { declared: `^${INCOMPATIBLE}` });
    const r = quartz(app, 'add', 'dialog', '-o', 'src/ui');
    expect(r.status).toBe(7);
    expect(r.stderr).toContain(`declared ^${INCOMPATIBLE} does not export`);
  });

  it('candidate source + candidate Core (tarball install): compatible', () => {
    const app = project(path.join(tmp, 'app'), { installed: CANDIDATE });
    const r = quartz(app, 'add', 'navigation-menu', 'dialog', '-o', 'src/ui');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`installed ${CANDIDATE}: matches ^${CANDIDATE}`);
    expect(listed(path.join(app, 'src/ui'))).toEqual(['dialog', 'interaction', 'navigation-menu']);
  });

  it('Core missing: copies, and never recommends installing an unpublished version', () => {
    const app = project(path.join(tmp, 'app'));
    const r = quartz(app, 'add', 'select', '-o', 'src/ui');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('is not installed');
    if (candidateUnpublished) {
      expect(r.stdout).toContain('is NOT on npm yet');
      expect(r.stdout).toContain('#evaluating-the-candidate');
      expect(r.stdout).not.toMatch(
        new RegExp(`npm install @quartz-headless/core@[\\^~]?${CANDIDATE.replace(/\./g, '\\.')}`),
      );
      expect(r.stdout).not.toMatch(/npm install @quartz-headless\/core\s*$/m);
    } else expect(r.stdout).toContain(`npm install @quartz-headless/core@^${CANDIDATE}`);
    expect(listed(path.join(app, 'src/ui'))).toEqual(['select']);
  });

  it('a primitive whose imports an earlier Core exports is copied with an unverified-pairing warning', () => {
    const app = project(path.join(tmp, 'app'), { installed: EARLIER });
    const r = quartz(app, 'add', 'pagination', '-o', 'src/ui');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`outside ^${CANDIDATE}`);
    expect(r.stdout).toContain('not verified');
  });

  it('an unreadable declaration (file: spec) is reported, not guessed', () => {
    const app = project(path.join(tmp, 'app'), { declared: 'file:../core.tgz' });
    const r = quartz(app, 'add', 'dialog', '-o', 'src/ui');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('cannot be checked');
  });

  it('Core-only copies are independent of npm Primitives and of any installed Core', () => {
    const app = project(path.join(tmp, 'app'), { installed: '0.1.0' });
    const r = quartz(app, 'add', 'overlay', 'splitter', '-o', 'src/ui');
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('@quartz-headless/core');
    expect(listed(path.join(app, 'src/ui'))).toContain('overlay');
  });

  it('an empty target directory (no package.json above it) is reported and still copies', () => {
    const empty = path.join(tmp, 'empty');
    fs.mkdirSync(empty);
    const r = quartz(empty, 'add', 'tooltip', '-o', 'out');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/No package\.json found above|is not installed/);
    expect(listed(path.join(empty, 'out'))).toEqual(['tooltip']);
  });

  it('--dry-run still refuses an incompatible Core without writing', () => {
    const app = project(path.join(tmp, 'app'), { installed: INCOMPATIBLE });
    const r = quartz(app, 'add', 'toast', '-o', 'src/ui', '--dry-run');
    expect(r.status).toBe(7);
    expect(fs.existsSync(path.join(app, 'src/ui'))).toBe(false);
  });
});

describe('core-compat helpers', () => {
  it('satisfies the ranges Quartz uses', () => {
    expect(satisfies('0.17.0', '^0.17.0')).toBe(true);
    expect(satisfies('0.17.3', '^0.17.0')).toBe(true);
    expect(satisfies('0.18.0', '^0.17.0')).toBe(false);
    expect(satisfies('0.16.0', '^0.17.0')).toBe(false);
    expect(satisfies('1.2.0', '^1.0.0')).toBe(true);
    expect(satisfies('1.0.0-rc.1', '^1.0.0')).toBe(false);
    expect(satisfies('1.0.0-rc.1', '1.0.0-rc.1')).toBe(true);
    expect(satisfies('0.17.0', '^0.16.0 || ^0.17.0')).toBe(true);
    expect(satisfies('0.17.2', '~0.17.0')).toBe(true);
    expect(satisfies('0.17.0', '>=0.16.0')).toBe(true);
  });

  it('derives the lowest declared version', () => {
    expect(minVersion('^0.16.0')).toBe('0.16.0');
    expect(minVersion('0.17.0')).toBe('0.17.0');
    expect(minVersion('file:../x.tgz')).toBeNull();
    expect(minVersion('latest')).toBeNull();
  });

  it('reads named, type-only and aliased Core imports', () => {
    const names = coreImports(
      "import { QzIdGenerator, type CollectionItem } from '@quartz-headless/core';\n" +
        "import type { OverlayPlacement as P } from '@quartz-headless/core';\n" +
        "import { other } from '@quartz-headless/primitives';",
    );
    expect([...names].sort()).toEqual(['CollectionItem', 'OverlayPlacement', 'QzIdGenerator']);
  });

  it('needs nothing for Core-layer files', () => {
    const result = assessCore(
      [
        {
          component: 'overlay',
          layer: 'core',
          src: 'x.ts',
          content: Buffer.from("from '../dismiss'"),
        },
      ],
      { outputDir: os.tmpdir() },
    );
    expect(result.verdict).toBe('not-needed');
  });
});
