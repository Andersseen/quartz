/** 0.32 immutable source selection, against a real temporary repository. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveSource } from './source.mjs';

const dir = mkdtempSync(join(tmpdir(), 'quartz-source-'));
const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
let serial = 0;
const commit = (path) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), `${path} ${serial++}\n`);
  git('add', '-A');
  git('commit', '-qm', path);
  return git('rev-parse', 'HEAD');
};
const at = {};

beforeAll(() => {
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'fixture');
  git('config', 'commit.gpgsign', 'false');
  at.stale = commit('packages/old.ts');
  git('switch', '-qc', 'feature');
  at.branchOnly = commit('packages/wip.ts');
  commit('packages/done.ts');
  git('switch', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'feature');
  at.candidate = git('rev-parse', 'HEAD');
  at.head = commit('docs/releases/evidence/review.json');
  git('switch', '-qc', 'unmerged');
  at.unmerged = commit('packages/unreviewed.ts');
  git('switch', '-q', 'main');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const select = (over) =>
  resolveSource({
    cwd: dir,
    publish: true,
    workflowRef: 'refs/heads/main',
    workflowSha: at.head,
    mainRef: 'main',
    ...over,
  });

describe('publication source eligibility', () => {
  it('accepts main’s head, and the candidate when only records changed since', () => {
    expect(select({ sourceRef: at.head })).toBe(at.head);
    expect(select({ sourceRef: at.candidate })).toBe(at.candidate);
  });

  it.each([
    ['a branch name', () => ({ sourceRef: 'main' }), /full commit SHA/],
    ['a short SHA', () => ({ sourceRef: at.head.slice(0, 12) }), /full commit SHA/],
    ['no source', () => ({ sourceRef: undefined }), /full commit SHA/],
    [
      'a dispatch from another branch',
      () => ({ sourceRef: at.head, workflowRef: 'refs/heads/unmerged' }),
      /dispatched from main/,
    ],
    ['an unknown SHA', () => ({ sourceRef: 'e'.repeat(40) }), /not a commit/],
    ['an unmerged commit', () => ({ sourceRef: at.unmerged }), /first-parent/],
    ['a PR-branch intermediate commit', () => ({ sourceRef: at.branchOnly }), /first-parent/],
    ['a stale commit', () => ({ sourceRef: at.stale }), /stale/],
  ])('rejects %s', (_label, over, message) => {
    expect(() => select(over())).toThrow(message);
  });
});

describe('non-publishing runs', () => {
  it('may validate any branch or commit, resolved to one SHA', () => {
    expect(select({ publish: false, sourceRef: 'unmerged' })).toBe(at.unmerged);
    expect(select({ publish: false, sourceRef: at.stale })).toBe(at.stale);
  });

  it('push and pull request runs use the event commit', () => {
    expect(select({ publish: false, sourceRef: undefined, workflowSha: at.candidate })).toBe(
      at.candidate,
    );
  });

  it('refuses an option-like ref', () => {
    expect(() => select({ publish: false, sourceRef: '--all' })).toThrow(/invalid/);
  });
});
