#!/usr/bin/env node
/**
 * Source selection (0.32): resolve the commit a workflow run works on ONCE, so no two jobs can
 * resolve a moving branch differently, and apply the publication eligibility policy.
 *
 * Eligibility for `publish=true` (all must hold; docs/releases/RELEASE_RUNBOOK.md §4):
 *   1. dispatched from `main`;
 *   2. `source_ref` is a full 40-character commit SHA;
 *   3. that commit is on main's first-parent history (a merged state, not a commit that only
 *      reached main inside a PR branch);
 *   4. since that commit, main changed only release records (`docs/`, CHANGELOG.md, ROADMAP.md), so
 *      stale code, packages, tooling or workflow can never be published.
 * A non-publishing dispatch may name any branch, tag or commit.
 *
 * CI: `node scripts/release/source.mjs` with SOURCE_REF, PUBLISH, WORKFLOW_REF, WORKFLOW_SHA; writes
 * `sha=` to GITHUB_OUTPUT. Needs a full-history checkout.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RECORD_PATHS = [':(exclude)docs/', ':(exclude)CHANGELOG.md', ':(exclude)ROADMAP.md'];

/**
 * @param {{cwd:string, sourceRef?:string, publish:boolean, workflowRef?:string, workflowSha:string,
 *   mainRef?:string}} options
 * @returns {string} the full commit SHA every job must check out; throws when ineligible
 */
export function resolveSource({
  cwd,
  sourceRef,
  publish,
  workflowRef,
  workflowSha,
  mainRef = 'origin/main',
}) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const commitOf = (ref) => {
    const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      cwd,
      encoding: 'utf8',
    });
    return r.status === 0 ? r.stdout.trim() : undefined;
  };
  const isSha = /^[0-9a-f]{40}$/.test(sourceRef ?? '');
  if (publish) {
    if (workflowRef !== 'refs/heads/main')
      throw new Error(`publication must be dispatched from main, not ${workflowRef}`);
    if (!isSha)
      throw new Error(`publication needs a full commit SHA as source_ref, got "${sourceRef}"`);
  }
  if (!sourceRef) return workflowSha;
  if (sourceRef.startsWith('-')) throw new Error(`invalid source_ref "${sourceRef}"`);
  // A branch name resolves to the remote branch: a fresh checkout has no other local branches.
  const sha = isSha
    ? commitOf(sourceRef)
    : (commitOf(`refs/remotes/origin/${sourceRef}`) ?? commitOf(sourceRef));
  if (!sha) throw new Error(`source_ref "${sourceRef}" is not a commit of this repository`);
  if (!publish) return sha;
  if (!git('rev-list', '--first-parent', mainRef).split('\n').includes(sha))
    throw new Error(`${sha} is not on main's first-parent history`);
  const changed = git('diff', '--name-only', sha, mainRef, '--', '.', ...RECORD_PATHS)
    .split('\n')
    .filter(Boolean);
  if (changed.length)
    throw new Error(
      `${sha} is stale: main changed ${changed.slice(0, 3).join(', ')}${changed.length > 3 ? ', …' : ''} since`,
    );
  return sha;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  try {
    const sha = resolveSource({
      cwd: process.cwd(),
      sourceRef: env['SOURCE_REF'] || undefined,
      publish: env['PUBLISH'] === 'true',
      workflowRef: env['WORKFLOW_REF'],
      workflowSha: env['WORKFLOW_SHA'],
    });
    console.log(`source commit: ${sha}`);
    if (env['GITHUB_OUTPUT']) appendFileSync(env['GITHUB_OUTPUT'], `sha=${sha}\n`);
  } catch (error) {
    console.error(`✗ source selection: ${error.message}`);
    process.exit(1);
  }
}
