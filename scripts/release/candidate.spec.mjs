import { describe, expect, it } from 'vitest';
import { manifestProblems, runProblems, selectArtifact, unexpectedEntries } from './candidate.mjs';

const COMMIT = 'a'.repeat(40);
const run = (over = {}) => ({
  repository: { full_name: 'Andersseen/quartz' },
  head_repository: { full_name: 'Andersseen/quartz' },
  path: '.github/workflows/deploy.yml',
  event: 'workflow_dispatch',
  status: 'completed',
  conclusion: 'success',
  head_branch: 'main',
  head_sha: 'b'.repeat(40),
  ...over,
});
const artifact = (over = {}) => ({
  id: 1,
  name: 'release-artifacts',
  expired: false,
  digest: `sha256:${'c'.repeat(64)}`,
  workflow_run: { id: 9 },
  ...over,
});

describe('candidate provenance (fail closed)', () => {
  it('accepts a successful dispatch from main, or from the candidate commit itself', () => {
    expect(runProblems(run(), COMMIT)).toEqual([]);
    expect(runProblems(run({ head_branch: 'feat/x', head_sha: COMMIT }), COMMIT)).toEqual([]);
  });

  it.each([
    ['another repository', { repository: { full_name: 'x/quartz' } }],
    ['a fork', { head_repository: { full_name: 'x/quartz' } }],
    ['another workflow', { path: '.github/workflows/other.yml' }],
    ['a push run', { event: 'push' }],
    ['a failed run', { conclusion: 'failure' }],
    ['a cancelled run', { conclusion: 'cancelled' }],
    ['an unfinished run', { status: 'in_progress', conclusion: null }],
    ['an unrelated branch', { head_branch: 'feat/x' }],
  ])('rejects %s', (_label, over) => {
    expect(runProblems(run(over), COMMIT)).not.toEqual([]);
  });

  it('rejects a missing run', () => expect(runProblems(null, COMMIT)).not.toEqual([]));

  it.each([
    ['no artifact', []],
    ['another name', [artifact({ name: 'coverage' })]],
    ['an expired artifact', [artifact({ expired: true })]],
    ['another run’s artifact', [artifact({ workflow_run: { id: 8 } })]],
    ['no digest', [artifact({ digest: undefined })]],
  ])('rejects %s', (_label, list) => {
    expect(() => selectArtifact(list, 9)).toThrow();
  });

  it('selects the usable artifact', () => expect(selectArtifact([artifact()], 9).id).toBe(1));

  it('requires the manifest to be the requested commit and version', () => {
    const manifest = { sourceCommit: COMMIT, version: '0.17.0' };
    expect(manifestProblems(manifest, { commit: COMMIT, version: '0.17.0' })).toEqual([]);
    expect(manifestProblems(manifest, { commit: 'd'.repeat(40), version: '0.18.0' })).toHaveLength(
      2,
    );
  });

  it('allows only the expected flat file names out of the zip', () => {
    expect(unexpectedEntries(['a-1.0.0.tgz', 'release-manifest.json', 'SHA256SUMS'])).toEqual([]);
    expect(unexpectedEntries(['../x.tgz', 'dir/a.tgz', 'run.sh'])).toHaveLength(3);
  });
});
