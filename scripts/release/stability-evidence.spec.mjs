import { syntheticReviewSet, tarballsOf } from './manual-evidence.fixtures.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { passingStabilityReport } from '../e2e/stability-fixtures.mjs';
import {
  BLOCKED,
  PASS,
  RELEASE_ENVIRONMENT,
  REQUIRED_JOBS,
  evaluateRelease,
  inspectRegistry,
  normalizeApprovals,
  normalizeEnvironment,
  parseAcceptanceRecord,
} from './acceptance.mjs';
import { packArtifacts, sha256 } from './artifacts.mjs';
import { fakeRegistry, makeRoot } from './fixtures.mjs';
import { planPublication } from './publish.mjs';
import { corePeerRangeFor } from './semver.mjs';
import {
  STABILITY_EVIDENCE_ARTIFACT,
  STABILITY_WORKFLOW_PATH,
  collectStabilityEvidence,
  findEvidenceArtifact,
  normalizeStabilityRun,
  stabilityCheck,
  stabilityRequirement,
} from './stability-evidence.mjs';

/**
 * 0.26 RC stability gate. Synthetic GitHub responses only (no network); the decision logic is the
 * real one. Each test corrupts ONE piece of a valid RC candidate and expects BLOCKED.
 */
const RC = '1.0.0-rc.1';
const COMMIT = 'a'.repeat(40); // release commit
const TESTED = 'b'.repeat(40); // commit the stability series ran on
const STABILITY_RUN = '555000111';
const MAINTAINER = 'release-maintainer';
// 0.28: manual gates are proven by review files from 0.17.0 on (SYNTHETIC fixtures, tests only).

const apiRun = (over = {}) => ({
  id: Number(STABILITY_RUN),
  path: STABILITY_WORKFLOW_PATH,
  event: 'workflow_dispatch',
  head_branch: 'main',
  status: 'completed',
  conclusion: 'success',
  run_attempt: 1,
  html_url: `https://github.com/o/r/actions/runs/${STABILITY_RUN}`,
  ...over,
});
const apiArtifacts = (over = {}) => ({
  artifacts: [
    { id: 9001, name: 'release-stability-diagnostics', expired: false },
    { id: 9002, name: STABILITY_EVIDENCE_ARTIFACT, expired: false, size_in_bytes: 4096, ...over },
  ],
});

/** Evidence as the preflight collects it, through the real collector with fake I/O. */
async function evidence({ run = apiRun(), artifacts = apiArtifacts(), report, download } = {}) {
  const r = report ?? (await passingStabilityReport({ commit: TESTED, runId: STABILITY_RUN }));
  return collectStabilityEvidence(
    { runId: STABILITY_RUN, testedCommit: TESTED },
    {
      ghGet: (path) => (path.endsWith('/artifacts') ? artifacts : run),
      downloadReport: download ?? (() => r),
    },
  );
}

/** `changedPaths(from, to, prefixes)` honours its path filter like `git diff -- <paths>`. */
const changed =
  (paths) =>
  (from, to, prefixes = []) =>
    paths.filter((p) => !prefixes.length || prefixes.some((prefix) => p.startsWith(prefix)));
const fakeGit = (over = {}) => ({
  isAncestor: () => true,
  changedPaths: changed(['docs/releases/1.0.0-rc.1-acceptance.md', 'CHANGELOG.md']),
  readFileAt: () => '{}',
  ...over,
});
const pointer = { runId: STABILITY_RUN, testedCommit: TESTED };
const ctx = async (over = {}) => ({
  version: RC,
  headCommit: COMMIT,
  git: fakeGit(),
  record: { stability: pointer },
  stability: await evidence(),
  ...over,
});
const expectCheck = (check, status, detail) => {
  expect(check.status, check.detail).toBe(status);
  if (detail) expect(check.detail).toMatch(detail);
};

describe('which releases need five-run evidence', () => {
  it('-rc.N and final 1.0.0 require it; 0.x, betas and other stable versions do not', () => {
    expect(stabilityRequirement('1.0.0-rc.1')).toMatchObject({ required: true, kind: 'rc' });
    expect(stabilityRequirement('0.17.0-rc.2')).toMatchObject({ required: true, kind: 'rc' });
    expect(stabilityRequirement('1.0.0')).toMatchObject({ required: true, kind: 'final' });
    for (const version of ['0.16.1', '0.17.0', '1.0.0-beta.1', '0.18.0-beta.3', '1.0.1', '1.1.0'])
      expect(stabilityRequirement(version).required, version).toBe(false);
  });

  it('a 0.x release or a beta passes the check as "not required" even with no evidence', () => {
    for (const version of ['0.16.1', '1.0.0-beta.2'])
      expectCheck(
        stabilityCheck({ version, headCommit: COMMIT, record: {} }),
        PASS,
        /not required/,
      );
  });
});

describe('RC stability evidence (fail closed)', () => {
  it('valid evidence: the right workflow, success, artifact, five rounds × three engines → PASS', async () => {
    expectCheck(
      stabilityCheck(await ctx()),
      PASS,
      /run 555000111 .* 5 rounds × chromium, firefox, webkit/,
    );
  });

  it('the release commit itself may be the tested commit', async () => {
    const report = await passingStabilityReport({ commit: COMMIT, runId: STABILITY_RUN });
    const check = stabilityCheck(
      await ctx({
        record: { stability: { runId: STABILITY_RUN, testedCommit: COMMIT } },
        stability: await evidence({ report }),
      }),
    );
    expectCheck(check, PASS);
  });

  it('missing evidence → BLOCKED', async () => {
    expectCheck(stabilityCheck(await ctx({ record: {} })), BLOCKED, /names none/);
    expectCheck(stabilityCheck(await ctx({ record: undefined })), BLOCKED, /names none/);
    expectCheck(stabilityCheck(await ctx({ stability: undefined })), BLOCKED, /not checked/);
    const notFound = collectStabilityEvidence(pointer, {
      ghGet: () => null,
      downloadReport: () => ({}),
    });
    expectCheck(stabilityCheck(await ctx({ stability: notFound })), BLOCKED, /not found/);
    const noAccess = collectStabilityEvidence(pointer, {
      ghGet: () => {
        throw new Error('HTTP 403');
      },
      downloadReport: () => ({}),
    });
    expectCheck(
      stabilityCheck(await ctx({ stability: noAccess })),
      BLOCKED,
      /cannot read the stability run: HTTP 403/,
    );
  });

  it('wrong workflow, wrong trigger or a workflow definition from another branch → BLOCKED', async () => {
    const check = async (run) => stabilityCheck(await ctx({ stability: await evidence({ run }) }));
    expectCheck(
      await check(apiRun({ path: '.github/workflows/deploy.yml' })),
      BLOCKED,
      /not \.github\/workflows\/release-stability\.yml/,
    );
    expectCheck(await check(apiRun({ event: 'push' })), BLOCKED, /triggered by push/);
    expectCheck(
      await check(apiRun({ head_branch: 'feat/fake-evidence' })),
      BLOCKED,
      /came from "feat\/fake-evidence"/,
    );
    // The API reports `path@ref` for reusable/dynamic runs; the ref suffix is ignored, the path is not.
    expectCheck(await check(apiRun({ path: `${STABILITY_WORKFLOW_PATH}@refs/heads/main` })), PASS);
  });

  it('failed, cancelled or still-running run → BLOCKED', async () => {
    for (const [over, detail] of [
      [{ conclusion: 'failure' }, /concluded failure/],
      [{ conclusion: 'cancelled' }, /concluded cancelled/],
      [{ status: 'in_progress', conclusion: null }, /status is in_progress/],
    ])
      expectCheck(
        stabilityCheck(await ctx({ stability: await evidence({ run: apiRun(over) }) })),
        BLOCKED,
        detail,
      );
  });

  it('missing, expired or unreadable artifact, or malformed report → BLOCKED', async () => {
    const none = await evidence({
      artifacts: { artifacts: [{ id: 1, name: 'release-stability-diagnostics' }] },
    });
    expectCheck(stabilityCheck(await ctx({ stability: none })), BLOCKED, /found 0/);
    const expired = await evidence({ artifacts: apiArtifacts({ expired: true }) });
    expectCheck(stabilityCheck(await ctx({ stability: expired })), BLOCKED, /has expired/);
    const unreadable = await evidence({
      download: () => {
        throw new Error('stability-report.json is not in the artifact');
      },
    });
    expectCheck(
      stabilityCheck(await ctx({ stability: unreadable })),
      BLOCKED,
      /not in the artifact/,
    );
    const malformed = await evidence({ report: { schema: 1, kind: 'something-else' } });
    expectCheck(stabilityCheck(await ctx({ stability: malformed })), BLOCKED, /evidence rejected/);
    expect(findEvidenceArtifact(null)).toEqual({ error: expect.stringMatching(/found 0/) });
  });

  it('a report from another run or for another commit → BLOCKED', async () => {
    const otherRun = await passingStabilityReport({ commit: TESTED, runId: '1' });
    expectCheck(
      stabilityCheck(await ctx({ stability: await evidence({ report: otherRun }) })),
      BLOCKED,
      /belongs to run 1/,
    );
    const otherCommit = await passingStabilityReport({
      commit: 'c'.repeat(40),
      runId: STABILITY_RUN,
    });
    expectCheck(
      stabilityCheck(await ctx({ stability: await evidence({ report: otherCommit }) })),
      BLOCKED,
      /is not the expected/,
    );
  });

  it('four rounds, a missing browser, retries, flaky or failed results → BLOCKED', async () => {
    const mutate = async (fn) => {
      const report = await passingStabilityReport({ commit: TESTED, runId: STABILITY_RUN });
      fn(report);
      return stabilityCheck(await ctx({ stability: await evidence({ report }) }));
    };
    expectCheck(
      await mutate((r) => (r.rounds = r.rounds.slice(0, 4))),
      BLOCKED,
      /4 rounds recorded, 5 required/,
    );
    expectCheck(
      await mutate((r) => (r.rounds[1].executions = r.rounds[1].executions.slice(0, 2))),
      BLOCKED,
      /round 2 ran \[chromium,firefox\]/,
    );
    expectCheck(await mutate((r) => (r.contract.retries = 1)), BLOCKED, /contract retries 1/);
    expectCheck(
      await mutate((r) => Object.assign(r.rounds[4].executions[1].counts, { flaky: 1, passed: 2 })),
      BLOCKED,
      /round 5 firefox: 1 flaky/,
    );
    expectCheck(
      await mutate((r) =>
        Object.assign(r.rounds[0].executions[2], { result: BLOCKED, exitCode: 1 }),
      ),
      BLOCKED,
      /round 1 webkit: result BLOCKED/,
    );
  });

  it('wrong commit binding: not an ancestor, or package/runtime source changed after the evidence → BLOCKED', async () => {
    expectCheck(
      stabilityCheck(await ctx({ git: fakeGit({ isAncestor: () => false }) })),
      BLOCKED,
      /not an ancestor/,
    );
    expectCheck(
      stabilityCheck(
        await ctx({
          git: fakeGit({
            changedPaths: changed([
              'CHANGELOG.md',
              'packages/primitives/src/select/select.directive.ts',
            ]),
          }),
        }),
      ),
      BLOCKED,
      /package\/runtime source changed after the tested commit \(packages\/primitives\/src\/select/,
    );
    for (const path of [
      'src/app/site/site-config.ts',
      'e2e/docs.spec.ts',
      'pnpm-lock.yaml',
      'packages/core/package.json',
    ])
      expectCheck(
        stabilityCheck(await ctx({ git: fakeGit({ changedPaths: changed([path]) }) })),
        BLOCKED,
        /only release metadata/,
      );
  });

  it('invalid record entry → BLOCKED and the record itself is rejected', async () => {
    expectCheck(
      stabilityCheck(
        await ctx({ record: { stability: { runId: 'latest', testedCommit: TESTED } } }),
      ),
      BLOCKED,
      /workflow run id/,
    );
    expect(() =>
      parseAcceptanceRecord(
        '```json release-acceptance\n' +
          JSON.stringify({
            schema: 1,
            version: RC,
            gates: {
              'manual-screen-reader': { status: 'pending' },
              'autofill-firefox-safari': { status: 'pending' },
            },
            stability: { runId: STABILITY_RUN, testedCommit: 'abc' },
          }) +
          '\n```',
      ),
    ).toThrow(/testedCommit must be a full commit SHA/);
  });

  it('normalizes the run response', () => {
    expect(normalizeStabilityRun(apiRun())).toMatchObject({
      id: STABILITY_RUN,
      path: STABILITY_WORKFLOW_PATH,
      headBranch: 'main',
    });
    expect(normalizeStabilityRun(null)).toBeNull();
  });
});

/** A real git repository: RC commit → release-metadata commit → final 1.0.0 commit. */
function finalReleaseRepo({ extraChange } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'quartz-stability-git-'));
  const run = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const write = (rel, text) => {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  const manifests = (version) => {
    write(
      'packages/core/package.json',
      JSON.stringify({ name: '@quartz-headless/core', version, sideEffects: false }, null, 2),
    );
    write(
      'packages/primitives/package.json',
      JSON.stringify(
        {
          name: '@quartz-headless/primitives',
          version,
          peerDependencies: {
            '@angular/core': '^21.2.0',
            '@quartz-headless/core': corePeerRangeFor(version),
          },
        },
        null,
        2,
      ),
    );
  };
  run('init', '-q');
  run('config', 'user.email', 'fixture@example.invalid');
  run('config', 'user.name', 'fixture');
  manifests('1.0.0-rc.1');
  write('packages/core/src/index.ts', 'export const x = 1;\n');
  write('docs/releases/1.0.0-rc.1-acceptance.md', '# rc\n');
  run('add', '-A');
  run('commit', '-q', '-m', 'rc');
  const rc = run('rev-parse', 'HEAD');
  manifests('1.0.0');
  write('CHANGELOG.md', '# 1.0.0\n');
  write('docs/releases/1.0.0-acceptance.md', '# final\n');
  extraChange?.(write);
  run('add', '-A');
  run('commit', '-q', '-m', 'release 1.0.0');
  const final = run('rev-parse', 'HEAD');
  const git = {
    isAncestor: (a, b) => {
      try {
        run('merge-base', '--is-ancestor', a, b);
        return true;
      } catch {
        return false;
      }
    },
    changedPaths: (a, b, paths) =>
      run('diff', '--name-only', `${a}..${b}`, '--', ...paths)
        .split('\n')
        .filter(Boolean),
    readFileAt: (commit, path) => run('show', `${commit}:${path}`),
  };
  return { rc, final, git };
}

describe('final 1.0.0 reuses the RC evidence only when the release changed metadata alone', () => {
  const finalCtx = async ({ rc, final, git }) => {
    const report = await passingStabilityReport({ commit: rc, runId: STABILITY_RUN });
    return {
      version: '1.0.0',
      headCommit: final,
      git,
      record: { stability: { runId: STABILITY_RUN, testedCommit: rc } },
      stability: collectStabilityEvidence(
        { runId: STABILITY_RUN, testedCommit: rc },
        {
          ghGet: (p) => (p.endsWith('/artifacts') ? apiArtifacts() : apiRun()),
          downloadReport: () => report,
        },
      ),
    };
  };

  it('version bump + Core peer + changelog + docs after the RC evidence → PASS', async () => {
    expectCheck(
      stabilityCheck(await finalCtx(finalReleaseRepo())),
      PASS,
      /only release metadata changed since/,
    );
  });

  it('a library source change after the RC evidence → BLOCKED', async () => {
    const repo = finalReleaseRepo({
      extraChange: (write) => write('packages/core/src/index.ts', 'export const x = 2;\n'),
    });
    expectCheck(stabilityCheck(await finalCtx(repo)), BLOCKED, /packages\/core\/src\/index\.ts/);
  });

  it('a manifest change beyond version / Core peer (e.g. sideEffects, Angular peer) → BLOCKED', async () => {
    const repo = finalReleaseRepo({
      extraChange: (write) =>
        write(
          'packages/core/package.json',
          JSON.stringify(
            { name: '@quartz-headless/core', version: '1.0.0', sideEffects: true },
            null,
            2,
          ),
        ),
    });
    expectCheck(
      stabilityCheck(await finalCtx(repo)),
      BLOCKED,
      /packages\/core\/package\.json changed beyond its version/,
    );
  });

  it('evidence from the final commit itself, or from a non-RC commit → BLOCKED', async () => {
    const repo = finalReleaseRepo();
    const self = await finalCtx({ ...repo, rc: repo.final });
    expectCheck(stabilityCheck(self), BLOCKED, /must come from the 1\.0\.0-rc\.N candidate/);
    const git = {
      ...repo.git,
      readFileAt: (c, p) =>
        c === repo.rc && p.endsWith('core/package.json')
          ? '{"version":"0.99.0"}'
          : repo.git.readFileAt(c, p),
    };
    expectCheck(
      stabilityCheck(await finalCtx({ ...repo, git })),
      BLOCKED,
      /not a 1\.0\.0-rc\.N candidate/,
    );
  });
});

describe('evaluateRelease end to end for an RC candidate', () => {
  const { root } = makeRoot(RC);
  const out = mkdtempSync(join(tmpdir(), 'quartz-rc-acceptance-'));
  const manifest = packArtifacts({ root, outDir: out, sourceCommit: COMMIT });
  const manifestSha256 = sha256(readFileSync(join(out, 'release-manifest.json')));
  const synth = syntheticReviewSet({
    version: RC,
    sourceCommit: TESTED,
    operator: MAINTAINER,
    tarballs: tarballsOf(manifest),
  });
  const matrix = [
    '| #   | Browser / SR / versions | Page · control | Steps | Expected | Actual | Outcome | Evidence |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...Array.from(
      { length: 14 },
      (_, i) => `| ${i + 1}   | NVDA / Firefox | \`/forms\` · Control | s | e | a | PASS | r.mp4 |`,
    ),
  ].join('\n');
  const executed = {
    status: 'executed',
    testedCommit: TESTED,
    date: '2026-12-01',
    tester: MAINTAINER,
  };
  const recordText = (stability) =>
    `# ${RC}\n\n\`\`\`json release-acceptance\n${JSON.stringify({
      schema: 1,
      version: RC,
      gates: {
        'manual-screen-reader': { ...executed, reviews: synth.gates['manual-screen-reader'] },
        'autofill-firefox-safari': {
          ...executed,
          scope: ['firefox', 'safari'],
          reviews: synth.gates['autofill-firefox-safari'],
        },
      },
      ...(stability ? { stability } : {}),
    })}\n\`\`\`\n`;
  const input = async (over = {}) => ({
    mode: 'publish',
    packages: {
      core: { version: RC },
      primitives: {
        version: RC,
        peerDependencies: { '@quartz-headless/core': corePeerRangeFor(RC) },
      },
    },
    headCommit: COMMIT,
    manifest,
    manifestSha256,
    expected: { version: RC, commit: COMMIT, manifestSha256 },
    runId: '4242',
    jobs: Object.fromEntries(
      [...REQUIRED_JOBS, 'release-acceptance'].map((n) => [n, { result: 'success' }]),
    ),
    recordPath: `docs/releases/${RC}-acceptance.md`,
    recordText: recordText(pointer),
    matrixText: matrix,
    manual: synth.manual,
    git: fakeGit(),
    environment: normalizeEnvironment(
      {
        name: RELEASE_ENVIRONMENT,
        can_admins_bypass: false,
        deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
        protection_rules: [
          {
            type: 'required_reviewers',
            reviewers: [{ type: 'User', reviewer: { login: MAINTAINER } }],
          },
        ],
      },
      { branch_policies: [{ name: 'main', type: 'branch' }] },
    ),
    approvals: normalizeApprovals('4242', [
      {
        state: 'approved',
        user: { login: MAINTAINER },
        environments: [{ name: RELEASE_ENVIRONMENT }],
      },
    ]),
    registry: inspectRegistry(manifest, (m) => planPublication(m, { exec: fakeRegistry().exec })),
    stability: await evidence(),
    ...over,
  });

  it('a fully accepted RC with valid five-run evidence passes every check', async () => {
    const result = evaluateRelease(await input());
    expect(result.blockers).toEqual([]);
    expect(result.checks.find((c) => c.id === 'rc-stability').status).toBe(PASS);
  });

  it('the same RC without a stability pointer, or with a failed run, is BLOCKED on that check alone', async () => {
    const without = evaluateRelease(
      await input({ recordText: recordText(undefined), stability: undefined }),
    );
    expect(without.blockers.map((b) => b.id)).toEqual(['rc-stability']);
    const failed = evaluateRelease(
      await input({ stability: await evidence({ run: apiRun({ conclusion: 'failure' }) }) }),
    );
    expect(failed.blockers.map((b) => b.id)).toEqual(['rc-stability']);
  });
});
