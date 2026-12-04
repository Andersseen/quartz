/**
 * 0.32: a manual review is bound to the exact publication artifacts, survives an evidence-only commit
 * and dies with any change to what was reviewed. SYNTHETIC reviews, temporary repositories only.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { evaluateRelease, RELEASE_ENVIRONMENT } from './acceptance.mjs';
import { packArtifacts, packageDifferences } from './artifacts.mjs';
import { makeRoot } from './fixtures.mjs';
import { evaluateReviews, sha256Hex } from './manual-evidence.mjs';
import {
  asFile,
  syntheticReview,
  syntheticReviewSet,
  tarballsOf,
} from './manual-evidence.fixtures.mjs';
import { PROVENANCE_FILE, reviewBuildIdentity, reviewedPaths } from './review-identity.mjs';
import { corePeerRangeFor } from './semver.mjs';

const VERSION = '0.17.0';
const OPERATOR = 'release-maintainer';
const temp = [];
const tmp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'quartz-identity-'));
  temp.push(dir);
  return dir;
};
afterAll(() => temp.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** A repository with packable packages and a reviewed consumer app, at commit A. */
function candidate() {
  const { root } = makeRoot(VERSION);
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const write = (rel, text) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  };
  const commit = (message) => {
    git('add', '-A');
    git('commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  write('consumer/app/src/app.ts', 'reviewed app\n');
  write('consumer/fixtures/angular-21.2/package-lock.json', '{}\n');
  write('consumer/fixtures/angular-22/package-lock.json', '{}\n');
  write('consumer/manual-review/scenarios.json', '{}\n');
  git('init', '-q');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'fixture');
  git('config', 'commit.gpgsign', 'false');
  const a = commit('candidate');
  const pack = (sourceCommit) => {
    const dir = tmp();
    const manifest = packArtifacts({ root, outDir: dir, sourceCommit });
    return { dir, manifest, manifestSha256: sha256(join(dir, 'release-manifest.json')) };
  };
  const helpers = {
    isAncestor: (from, to) => {
      try {
        git('merge-base', '--is-ancestor', from, to);
        return true;
      } catch {
        return false;
      }
    },
    changedPaths: (from, to, paths) =>
      git('diff', '--name-only', `${from}..${to}`, '--', ...paths)
        .split('\n')
        .filter(Boolean),
  };
  return { root, git, write, commit, pack, helpers, a };
}

/** Evaluate the two manual gates for `head`, with reviews collected on `reviewed`. */
function gates(repo, { head, reviewed, publication, testedCommit = repo.a, mutate }) {
  const synth = syntheticReviewSet({
    version: VERSION,
    sourceCommit: repo.a,
    operator: OPERATOR,
    tarballs: tarballsOf(reviewed.manifest),
  });
  mutate?.(synth);
  const gate = (id, extra = {}) => ({
    status: 'executed',
    testedCommit,
    date: '2026-12-04',
    tester: OPERATOR,
    reviews: synth.gates[id],
    ...extra,
  });
  const record = {
    schema: 1,
    version: VERSION,
    gates: {
      'manual-screen-reader': gate('manual-screen-reader'),
      'autofill-firefox-safari': gate('autofill-firefox-safari', { scope: ['firefox', 'safari'] }),
    },
  };
  const result = evaluateRelease({
    mode: 'pre-approval',
    packages: {
      core: { version: VERSION },
      primitives: {
        version: VERSION,
        peerDependencies: { '@quartz-headless/core': corePeerRangeFor(VERSION) },
      },
    },
    headCommit: head,
    manifest: publication.manifest,
    manifestSha256: publication.manifestSha256,
    recordText: `\`\`\`json release-acceptance\n${JSON.stringify(record)}\n\`\`\`\n`,
    manual: synth.manual,
    git: repo.helpers,
    environment: { exists: false, name: RELEASE_ENVIRONMENT },
  });
  const manual = result.checks.filter((c) => c.id.startsWith('gate:'));
  return {
    statuses: manual.map((c) => c.status),
    detail: manual.map((c) => c.detail).join('\n'),
  };
}

describe('evidence-only commit lifecycle', () => {
  it('reviews of commit A are accepted for commit B, which rebuilds the identical tarballs', () => {
    const repo = candidate();
    const reviewed = repo.pack(repo.a);
    repo.write('docs/releases/evidence/0.17.0/review.json', '{}\n');
    repo.write(`docs/releases/${VERSION}-acceptance.md`, 'evidence recorded\n');
    const b = repo.commit('record evidence');
    const publication = repo.pack(b);

    expect(publication.manifestSha256).not.toBe(reviewed.manifestSha256);
    expect(publication.manifest.sourceCommit).toBe(b);
    expect(packageDifferences(reviewed.manifest, publication.manifest)).toEqual([]);
    expect(gates(repo, { head: b, reviewed, publication }).statuses).toEqual(['PASS', 'PASS']);
  });

  it.each([
    ['package contents', 'packages/core/dist/fesm2022/quartz-headless-core.mjs'],
    ['the reviewed application', 'consumer/app/src/app.ts'],
    ['the reviewed fixture dependencies', 'consumer/fixtures/angular-21.2/package-lock.json'],
    ['the scenario definitions', 'consumer/manual-review/scenarios.json'],
  ])('a later change to %s invalidates the evidence', (_label, path) => {
    const repo = candidate();
    const reviewed = repo.pack(repo.a);
    repo.write(path, 'changed\n');
    const b = repo.commit('change');
    const out = gates(repo, { head: b, reviewed, publication: repo.pack(b) });
    expect(out.statuses).toEqual(['BLOCKED', 'BLOCKED']);
    expect(out.detail).toMatch(/changed after the reviewed commit|is not the publication artifact/);
  });

  it('another fixture’s lockfile does not invalidate it', () => {
    const repo = candidate();
    const reviewed = repo.pack(repo.a);
    repo.write('consumer/fixtures/angular-22/package-lock.json', '{ "changed": true }\n');
    const b = repo.commit('other fixture');
    expect(gates(repo, { head: b, reviewed, publication: repo.pack(b) }).statuses).toEqual([
      'PASS',
      'PASS',
    ]);
  });

  it('an older or locally modified build of the same version is rejected by its hashes', () => {
    const repo = candidate();
    const publication = repo.pack(repo.a);
    const dist = 'packages/core/dist/fesm2022/quartz-headless-core.mjs';
    const original = readFileSync(join(repo.root, dist));
    repo.write(dist, 'export const locallyModified = true;\n');
    const modified = repo.pack(repo.a);
    writeFileSync(join(repo.root, dist), original);
    const out = gates(repo, { head: repo.a, reviewed: modified, publication });
    expect(out.statuses).toEqual(['BLOCKED', 'BLOCKED']);
    expect(out.detail).toMatch(/build\.tarballs\.core\.sha256 .* is not the publication artifact/);
  });
});

describe('artifact binding of review files', () => {
  const sourceCommit = 'b'.repeat(40);
  const manifest = {
    packages: [
      { key: 'core', filename: 'core.tgz', sha256: 'c'.repeat(64) },
      { key: 'primitives', filename: 'primitives.tgz', sha256: 'd'.repeat(64) },
    ],
  };
  const synth = syntheticReviewSet({ version: VERSION, sourceCommit });
  const problems = (mutate, over = {}) => {
    const review = syntheticReview({
      version: VERSION,
      sourceCommit,
      pairing: 'firefox',
      rows: [14],
      mutate,
    });
    return evaluateReviews([asFile(review)], {
      ...synth.manual,
      version: VERSION,
      rows: [14],
      manifest,
      ...over,
    }).problems.filter((p) => !p.includes('has no PASS evidence'));
  };

  it('accepts exactly the publication tarballs', () => expect(problems()).toEqual([]));

  it.each([
    [
      'an incorrect Core hash',
      (r) => (r.build.tarballs.core.sha256 = '1'.repeat(64)),
      /core\.sha256/,
    ],
    [
      'an incorrect Primitives hash',
      (r) => (r.build.tarballs.primitives.sha256 = '2'.repeat(64)),
      /primitives\.sha256/,
    ],
    [
      'swapped (valid but unrelated) hashes',
      (r) => {
        const { core, primitives } = r.build.tarballs;
        [core.sha256, primitives.sha256] = [primitives.sha256, core.sha256];
      },
      /is not the publication artifact/,
    ],
    ['a missing artifact identity', (r) => delete r.build.tarballs, /must be a sha256/],
    ['another file name', (r) => (r.build.tarballs.core.file = 'other.tgz'), /is not core\.tgz/],
    [
      'locally packed tarballs',
      (r) => (r.build.source = 'dist'),
      /manifest-verified release artifacts/,
    ],
    [
      'mismatched installed versions',
      (r) => (r.build.versions['@quartz-headless/core'] = '0.16.0'),
      /build\.versions/,
    ],
    ['an unknown fixture', (r) => (r.build.fixture = 'mine'), /not a known consumer fixture/],
  ])('rejects %s', (_label, mutate, expected) => {
    expect(problems(mutate).join('\n')).toMatch(expected);
  });

  it('rejects an unrelated commit', () => {
    const git = { isAncestor: () => false, changedPaths: () => [] };
    expect(problems(undefined, { git, headCommit: 'e'.repeat(40) }).join('\n')).toMatch(
      /not an ancestor/,
    );
  });

  it('rejects synthetic evidence unless a test explicitly allows it', () => {
    expect(problems(undefined, { allowSynthetic: false }).join('\n')).toMatch(/synthetic/);
  });

  it('rejects the whole set when one review is of another artifact', () => {
    const repo = candidate();
    const publication = repo.pack(repo.a);
    const out = gates(repo, {
      head: repo.a,
      reviewed: publication,
      publication,
      mutate: (s) => {
        const review = structuredClone(s.reviews.nvda);
        review.build.tarballs.core.sha256 = '3'.repeat(64);
        const file = asFile(review);
        s.manual.files[file.file] = file.text;
        s.gates['manual-screen-reader'][1].sha256 = sha256Hex(file.text);
      },
    });
    expect(out.statuses).toEqual(['BLOCKED', 'PASS']);
  });

  it('rejects a record whose testedCommit is not the reviewed commit', () => {
    const repo = candidate();
    const reviewed = repo.pack(repo.a);
    repo.write('docs/note.md', 'x\n');
    const b = repo.commit('docs');
    const out = gates(repo, { head: b, reviewed, publication: repo.pack(b), testedCommit: b });
    expect(out.statuses).toEqual(['BLOCKED', 'BLOCKED']);
    expect(out.detail).toMatch(/record declares testedCommit/);
  });

  it('blocks when there is no verified publication manifest', () => {
    const repo = candidate();
    const reviewed = repo.pack(repo.a);
    const out = gates(repo, { head: repo.a, reviewed, publication: { manifest: undefined } });
    expect(out.detail).toMatch(/no verified publication manifest/);
  });
});

describe('review page build identity', () => {
  it('is clean only when the reviewed paths match the packed commit', () => {
    const repo = candidate();
    const { dir, manifestSha256 } = repo.pack(repo.a);
    const identity = () =>
      reviewBuildIdentity({ root: repo.root, fixture: 'angular-21.2', artifactsDir: dir });
    expect(identity()).toEqual({ sourceCommit: repo.a, dirty: false });

    writeFileSync(
      join(dir, PROVENANCE_FILE),
      JSON.stringify({ runId: 7, runUrl: 'https://example.invalid/7', manifestSha256 }),
    );
    expect(identity().hostedRun).toEqual({ id: '7', url: 'https://example.invalid/7' });
    writeFileSync(join(dir, PROVENANCE_FILE), JSON.stringify({ manifestSha256: 'f'.repeat(64) }));
    expect(identity().hostedRun).toBeUndefined();

    repo.write('docs/evidence.md', 'x\n');
    repo.commit('docs');
    expect(identity().dirty).toBe(false);
    repo.write('consumer/app/src/untracked.ts', 'x\n');
    expect(identity().dirty).toBe(true);
    rmSync(join(repo.root, 'consumer/app/src/untracked.ts'));
    repo.write('consumer/app/src/app.ts', 'other\n');
    repo.commit('later app change');
    expect(identity().dirty).toBe(true);
  });

  it('covers the reviewed application', () => {
    expect(reviewedPaths('angular-21.2')).toContain('consumer/app/');
  });
});
