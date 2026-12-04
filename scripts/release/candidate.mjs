#!/usr/bin/env node
/**
 * Candidate handoff (0.32): obtain the EXACT tarballs a successful hosted validation run built, so a
 * person reviews what would be published. Read-only against GitHub (needs `gh` with read access);
 * no npm credentials, no publication permission.
 *
 *   pnpm release:candidate --commit <40-char sha> --version X.Y.Z [--run-id N] [--out DIR]
 *
 * The run must be a successful `workflow_dispatch` of `.github/workflows/deploy.yml` in this
 * repository, started from `main` or from the candidate commit itself. Its unexpired
 * `release-artifacts` zip is checked against GitHub's digest, unpacked into a new empty directory
 * and verified against its manifest (hashes, integrity, package contract, source commit, version).
 * There is no option to point at a URL or a local zip.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST_FILE, verifyManifestFiles } from './artifacts.mjs';
import { PROVENANCE_FILE } from './review-identity.mjs';
import { redact } from './registry.mjs';

export const REPOSITORY = 'Andersseen/quartz';
export const WORKFLOW_PATH = '.github/workflows/deploy.yml';
export const ARTIFACT_NAME = 'release-artifacts';

/** Problems that disqualify a workflow run as the origin of candidate `commit`. */
export function runProblems(run, commit) {
  if (!run) return ['the workflow run does not exist'];
  const p = [];
  if (run.repository?.full_name !== REPOSITORY)
    p.push(`run belongs to ${run.repository?.full_name}, not ${REPOSITORY}`);
  if (run.head_repository?.full_name !== REPOSITORY)
    p.push('run was started from a fork or an unknown repository');
  if (run.path?.split('@')[0] !== WORKFLOW_PATH)
    p.push(`run is of ${run.path}, not ${WORKFLOW_PATH}`);
  if (run.event !== 'workflow_dispatch')
    p.push(`run event is ${run.event}: only a manual dispatch runs the full consumer matrix`);
  if (run.status !== 'completed' || run.conclusion !== 'success')
    p.push(`run is ${run.status}/${run.conclusion}, not completed/success`);
  // The workflow definition that produced the artifact must itself be main's or the candidate's.
  if (run.head_branch !== 'main' && run.head_sha !== commit)
    p.push(`run was dispatched from ${run.head_branch}, neither main nor the candidate commit`);
  return p;
}

/** The single usable artifact of a run, or the reason there is none. */
export function selectArtifact(artifacts, runId) {
  const named = (artifacts ?? []).filter((a) => a.name === ARTIFACT_NAME);
  if (named.length !== 1)
    throw new Error(`run ${runId} has ${named.length} "${ARTIFACT_NAME}" artifacts, expected one`);
  const [artifact] = named;
  if (artifact.expired)
    throw new Error(`the ${ARTIFACT_NAME} artifact of run ${runId} expired (30-day retention)`);
  if (String(artifact.workflow_run?.id) !== String(runId))
    throw new Error('the artifact belongs to another run');
  if (!/^sha256:[0-9a-f]{64}$/.test(artifact.digest ?? ''))
    throw new Error('GitHub reports no sha256 digest for the artifact');
  return artifact;
}

/** The manifest must describe exactly the requested candidate. */
export function manifestProblems(manifest, { commit, version }) {
  const p = [];
  if (manifest.sourceCommit !== commit)
    p.push(`artifacts were packed from ${manifest.sourceCommit}, not ${commit}`);
  if (manifest.version !== version)
    p.push(`artifacts are version ${manifest.version}, expected ${version}`);
  return p;
}

/** Only flat, expected file names may leave the zip. */
export const unexpectedEntries = (entries) =>
  entries.filter((e) => !/^([a-z0-9][a-z0-9.-]*\.tgz|release-manifest\.json|SHA256SUMS)$/i.test(e));

function gh(path, options = {}) {
  const r = spawnSync('gh', ['api', path], { maxBuffer: 64 * 2 ** 20, ...options });
  if (r.status !== 0)
    throw new Error(redact(String(r.stderr).trim().split('\n').pop() || `gh exited ${r.status}`));
  return r.stdout;
}
const ghJson = (path) => JSON.parse(gh(path, { encoding: 'utf8' }));

function main(argv) {
  const opt = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i === -1 ? undefined : argv[i + 1];
  };
  const commit = opt('commit');
  const version = opt('version');
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) throw new Error('--commit <full 40-char SHA> required');
  if (!version) throw new Error('--version X.Y.Z required');
  const out = resolve(opt('out') ?? `release-artifacts/candidate-${commit.slice(0, 12)}`);
  if (existsSync(out)) throw new Error(`${out} already exists; remove it or pass another --out`);
  const base = `repos/${REPOSITORY}/actions`;

  // `-f source_ref=` builds another commit than the run's own head, so a run found by listing is
  // confirmed by the manifest inside it; --run-id skips the search.
  const runIds = opt('run-id')
    ? [opt('run-id')]
    : ghJson(`${base}/workflows/deploy.yml/runs?event=workflow_dispatch&status=success&per_page=30`)
        .workflow_runs.filter((run) => !runProblems(run, commit).length)
        .map((run) => String(run.id));

  const rejected = [];
  for (const runId of runIds) {
    const work = mkdtempSync(join(tmpdir(), 'quartz-candidate-'));
    try {
      const run = ghJson(`${base}/runs/${runId}`);
      const problems = runProblems(run, commit);
      if (problems.length) throw new Error(problems.join('; '));
      const artifact = selectArtifact(
        ghJson(`${base}/runs/${runId}/artifacts?per_page=100`).artifacts,
        runId,
      );
      const bytes = gh(`${base}/artifacts/${artifact.id}/zip`);
      const digest = `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
      if (digest !== artifact.digest)
        throw new Error(`downloaded zip is ${digest}, GitHub recorded ${artifact.digest}`);
      const zip = join(work, 'artifact.zip');
      writeFileSync(zip, bytes);
      const listing = spawnSync('unzip', ['-Z1', zip], { encoding: 'utf8' });
      if (listing.status !== 0) throw new Error('the artifact zip cannot be listed');
      const entries = listing.stdout.split('\n').filter(Boolean);
      if (unexpectedEntries(entries).length)
        throw new Error(`unexpected zip entries: ${unexpectedEntries(entries).join(', ')}`);
      const staging = join(work, 'files');
      mkdirSync(staging);
      if (spawnSync('unzip', ['-q', zip, '-d', staging]).status !== 0)
        throw new Error('the artifact zip cannot be unpacked');
      const manifest = verifyManifestFiles(staging);
      const mismatched = manifestProblems(manifest, { commit, version });
      if (mismatched.length) throw new Error(mismatched.join('; '));

      mkdirSync(out, { recursive: true });
      for (const entry of entries)
        writeFileSync(join(out, entry), readFileSync(join(staging, entry)));
      verifyManifestFiles(out, { expectedCommit: commit });
      const manifestSha256 = createHash('sha256')
        .update(readFileSync(join(out, MANIFEST_FILE)))
        .digest('hex');
      const provenance = {
        runId,
        runUrl: run.html_url,
        artifactId: artifact.id,
        artifactDigest: artifact.digest,
        artifactExpiresAt: artifact.expires_at,
        sourceCommit: commit,
        manifestSha256,
      };
      writeFileSync(join(out, PROVENANCE_FILE), JSON.stringify(provenance, null, 2) + '\n');
      console.log(`✓ candidate ${version} @ ${commit}\n  validation run ${run.html_url}`);
      console.log(`  artifact expires ${artifact.expires_at}`);
      for (const p of manifest.packages)
        console.log(`  ${p.filename}\n    sha256    ${p.sha256}\n    integrity ${p.integrity}`);
      console.log(
        `\nReview exactly these files, from a checkout of that commit:\n  git switch --detach ${commit}\n  pnpm install --frozen-lockfile\n  QUARTZ_RELEASE_ARTIFACTS=${out} pnpm review:manual`,
      );
      return;
    } catch (error) {
      rejected.push(`run ${runId}: ${error.message}`);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
  throw new Error(
    `no usable validation run for ${commit}.\n  ${rejected.join('\n  ') || 'no successful manual dispatch found'}\nStart one: gh workflow run deploy.yml --ref main -f source_ref=${commit} -f publish=false -f confirm_version=${version}`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`\n✗ release candidate: ${redact(error.message)}\n`);
    process.exit(1);
  }
}
