/**
 * What a manual review is bound to (0.32), and what invalidates it.
 *
 * Identity of a review = the two package tarballs (sha256, compared with the publication manifest by
 * manual-evidence.mjs) PLUS the application the tester actually operated, which the tarballs do not
 * cover: the consumer app, the reviewed fixture's dependency lockfile and the scenario definitions.
 * `packages/` stays in the list as a second, conservative check.
 *
 * Deliberately NOT included: `docs/**` and the acceptance record (committing evidence must not
 * invalidate it), the review page and harness (they present the app, they are not the app), the
 * generated playground examples (compiled in the consumer but never rendered) and repository build
 * configuration or tooling dependencies (anything that matters there changes a tarball hash).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const REVIEW_FIXTURES = ['angular-21.2-min', 'angular-21.2', 'angular-22'];
/** Written next to the downloaded artifacts by `candidate.mjs`. */
export const PROVENANCE_FILE = 'candidate-provenance.json';

export const reviewedPaths = (fixture) => [
  'packages/',
  'consumer/app/',
  `consumer/fixtures/${fixture}/`,
  'consumer/manual-review/scenarios.json',
];

/**
 * Identity the review page records. `dirty` is true unless the reviewed paths in the working tree
 * are exactly those of the commit the tarballs were packed from (unknown commit included).
 * @param {{root:string, fixture:string, artifactsDir?:string}} options
 */
export function reviewBuildIdentity({ root, fixture, artifactsDir }) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const dir = artifactsDir ? resolve(artifactsDir) : undefined;
  const manifestBytes = dir ? readFileSync(join(dir, 'release-manifest.json')) : undefined;
  const sourceCommit = manifestBytes
    ? JSON.parse(manifestBytes).sourceCommit
    : git('rev-parse', 'HEAD');
  const paths = reviewedPaths(fixture);
  let dirty;
  try {
    dirty =
      git('diff', '--name-only', sourceCommit, '--', ...paths) !== '' ||
      git('ls-files', '--others', '--exclude-standard', '--', ...paths) !== '';
  } catch {
    dirty = true;
  }
  let hostedRun;
  if (dir && existsSync(join(dir, PROVENANCE_FILE))) {
    const provenance = JSON.parse(readFileSync(join(dir, PROVENANCE_FILE), 'utf8'));
    // A provenance note left over from another download must not describe these tarballs.
    if (provenance.manifestSha256 === createHash('sha256').update(manifestBytes).digest('hex'))
      hostedRun = { id: String(provenance.runId), url: provenance.runUrl };
  }
  return { sourceCommit, dirty, ...(hostedRun ? { hostedRun } : {}) };
}
