/** 0.32 regression: fixture git commands must never touch the repository whose hook ran the tests. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { isolateGitEnvironment, localGitVariables } from './git-env.mjs';

const temp = [];
afterAll(() => temp.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const clean = isolateGitEnvironment({ ...process.env });
const git = (cwd, env, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
function repo(file) {
  const dir = mkdtempSync(join(tmpdir(), 'quartz-git-env-'));
  temp.push(dir);
  git(dir, clean, 'init', '-q');
  writeFileSync(join(dir, file), `${file}\n`);
  git(dir, clean, 'add', file);
  return dir;
}
/** What a hook of `parent` exports to its children. */
const hookEnv = (parent) => ({
  ...clean,
  GIT_INDEX_FILE: join(parent, '.git/index'),
  GIT_DIR: join(parent, '.git'),
  GIT_WORK_TREE: parent,
});

describe('git environment isolation', () => {
  it('without it, a fixture command lands in the parent index (the defect)', () => {
    const parent = repo('staged.txt');
    const fixture = repo('own.txt');
    writeFileSync(join(parent, 'fixture-path.txt'), 'x\n');
    git(fixture, hookEnv(parent), 'add', '-A');
    expect(git(parent, clean, 'ls-files')).toContain('fixture-path.txt');
  });

  it('with it, the parent index, work tree and staged changes are untouched', () => {
    const parent = repo('staged.txt');
    const fixture = repo('own.txt');
    const index = readFileSync(join(parent, '.git/index'));
    writeFileSync(join(fixture, 'new.txt'), 'x\n');
    git(fixture, isolateGitEnvironment(hookEnv(parent)), 'add', '-A');
    expect(git(fixture, clean, 'ls-files').split('\n')).toEqual(['new.txt', 'own.txt']);
    expect(readFileSync(join(parent, '.git/index'))).toEqual(index);
    expect(git(parent, clean, 'status', '--porcelain')).toBe('A  staged.txt');
  });

  it('removes every repository-local variable', () => {
    expect(localGitVariables()).toEqual(
      expect.arrayContaining(['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']),
    );
  });

  it('is active in this test process (vitest setup file)', () => {
    for (const name of localGitVariables()) expect(process.env[name], name).toBeUndefined();
  });
});
