/**
 * RC stability evidence gate (0.26) for the release preflight.
 *
 * docs/roadmap/1.0-validation.md (V1-REL-04) requires five consecutive full, retry-free E2E runs of
 * the release candidate. That evidence is produced ONLY by `.github/workflows/release-stability.yml`
 * (`pnpm e2e:stability`) and is checked here through the GitHub API — never by trusting text:
 *
 *  - The acceptance record names the workflow run (`stability.runId`) and the commit it tested
 *    (`stability.testedCommit`). That is a pointer, not a claim: an agent can edit a file.
 *  - The preflight reads the run (`GET /actions/runs/{id}`): it must be the stability workflow file,
 *    dispatched (`workflow_dispatch`) from `main`, `completed` with conclusion `success`.
 *  - It downloads the run's `release-stability-evidence` artifact (must exist and not be expired)
 *    and validates `stability-report.json` with the same validator the runner uses: five rounds,
 *    three engines, 0 retries, 2 workers, no failure / flaky / unexpected skip, clean tree, the
 *    validated build, bound to this run id and to the tested commit.
 *  - Binding to the candidate: the tested commit must be an ancestor of the release commit, and
 *    everything that changed since may only be release metadata (`docs/**`, `CHANGELOG.md`). For the
 *    final `1.0.0` the evidence must come from a `1.0.0-rc.N` commit and the two package manifests may
 *    additionally change, but only their `version` and the Primitives → Core peer.
 *
 * Applies to `X.Y.Z-rc.N` candidates and to the final `1.0.0`. Ordinary 0.x releases and betas are
 * not gated by it (the check reports PASS "not required"). Anything missing, unreadable, expired,
 * malformed or mismatched is BLOCKED (fail closed).
 */
import { parse } from './semver.mjs';
import {
  STABILITY_EVIDENCE_ARTIFACT,
  STABILITY_WORKFLOW_PATH,
  validateStabilityReport,
} from '../e2e/stability-lib.mjs';

export { STABILITY_EVIDENCE_ARTIFACT, STABILITY_WORKFLOW_PATH };

const SHA = /^[0-9a-f]{40}$/;
const RUN_ID = /^[1-9]\d{0,19}$/;
/** Paths that may change between the tested commit and the release commit (release metadata). */
export const METADATA_PATHS = [/^docs\//, /^CHANGELOG\.md$/];
const MANIFESTS = ['packages/core/package.json', 'packages/primitives/package.json'];

/** Which releases need RC stability evidence. */
export function stabilityRequirement(version) {
  let v;
  try {
    v = parse(version);
  } catch {
    return { required: true, kind: 'invalid', reason: `version "${version}" cannot be parsed` };
  }
  if (v.pre.length && v.pre[0] === 'rc') return { required: true, kind: 'rc' };
  if (!v.pre.length && v.major === 1 && v.minor === 0 && v.patch === 0)
    return { required: true, kind: 'final' };
  return {
    required: false,
    kind: null,
    reason: v.pre.length
      ? `${version} is a ${v.pre[0]} prerelease; the five-run gate applies to -rc.N and final 1.0.0`
      : `${version} is not a release candidate or 1.0.0; the five-run gate applies to -rc.N and final 1.0.0`,
  };
}

/** Validate the optional `stability` entry of a release-acceptance block. Throws on problems. */
export function parseStabilityPointer(stability) {
  if (stability === undefined) return undefined;
  if (!stability || typeof stability !== 'object') throw new Error('stability must be an object');
  const runId = String(stability.runId ?? '');
  if (!RUN_ID.test(runId)) throw new Error('stability.runId must be a workflow run id');
  if (!SHA.test(stability.testedCommit ?? ''))
    throw new Error('stability.testedCommit must be a full commit SHA');
  return { runId, testedCommit: stability.testedCommit };
}

/** Normalize `GET /repos/{o}/{r}/actions/runs/{id}`. */
export function normalizeStabilityRun(run) {
  if (!run) return null;
  return {
    id: String(run.id),
    path: String(run.path ?? '').replace(/@.*$/, ''),
    event: run.event,
    headBranch: run.head_branch,
    status: run.status,
    conclusion: run.conclusion,
    runAttempt: run.run_attempt,
    url: run.html_url,
  };
}

/** Pick the evidence artifact from `GET /repos/{o}/{r}/actions/runs/{id}/artifacts`. */
export function findEvidenceArtifact(listing) {
  const artifacts = Array.isArray(listing?.artifacts) ? listing.artifacts : [];
  const matches = artifacts.filter((a) => a.name === STABILITY_EVIDENCE_ARTIFACT);
  if (matches.length !== 1)
    return {
      error: `expected one "${STABILITY_EVIDENCE_ARTIFACT}" artifact, found ${matches.length}`,
    };
  const a = matches[0];
  return { id: String(a.id), expired: Boolean(a.expired), sizeInBytes: a.size_in_bytes };
}

/**
 * Gather the evidence (I/O injected): `ghGet(path)` returns parsed JSON or null for 404,
 * `downloadReport(artifactId)` returns the parsed `stability-report.json`. Never throws: problems
 * become `{ error }` so the evaluator blocks with a precise reason.
 */
export function collectStabilityEvidence(pointer, { ghGet, downloadReport }) {
  try {
    const run = normalizeStabilityRun(ghGet(`repos/{owner}/{repo}/actions/runs/${pointer.runId}`));
    if (!run) return { error: `workflow run ${pointer.runId} not found` };
    const artifact = findEvidenceArtifact(
      ghGet(`repos/{owner}/{repo}/actions/runs/${pointer.runId}/artifacts`),
    );
    if (artifact.error) return { run, error: artifact.error };
    if (artifact.expired) return { run, artifact, error: `artifact ${artifact.id} has expired` };
    let report;
    try {
      report = downloadReport(artifact.id);
    } catch (error) {
      return { run, artifact, error: `cannot read the evidence artifact: ${error.message}` };
    }
    return { run, artifact, report };
  } catch (error) {
    return { error: `cannot read the stability run: ${error.message}` };
  }
}

/** Compare two package manifests ignoring `version` and the Primitives → Core peer. */
function manifestDiffersBeyondVersion(before, after) {
  const strip = (text) => {
    const json = JSON.parse(text);
    delete json.version;
    if (json.peerDependencies) delete json.peerDependencies['@quartz-headless/core'];
    return JSON.stringify(json);
  };
  return strip(before) !== strip(after);
}

function bindingProblems({ requirement, pointer, headCommit, version, git }) {
  const problems = [];
  if (!SHA.test(headCommit ?? '')) return ['release commit unknown'];
  if (pointer.testedCommit === headCommit) {
    if (requirement.kind === 'final')
      problems.push(
        'final 1.0.0 evidence must come from the 1.0.0-rc.N candidate commit, not the release commit',
      );
    return problems;
  }
  if (!git?.isAncestor(pointer.testedCommit, headCommit))
    return [
      `tested commit ${pointer.testedCommit} is not an ancestor of the release commit ${headCommit}`,
    ];
  const changed = git.changedPaths(pointer.testedCommit, headCommit, []);
  const allowed = (path) =>
    METADATA_PATHS.some((re) => re.test(path)) ||
    (requirement.kind === 'final' && MANIFESTS.includes(path));
  const outside = changed.filter((path) => !allowed(path));
  if (outside.length)
    problems.push(
      `package/runtime source changed after the tested commit (${outside.slice(0, 4).join(', ')}${outside.length > 4 ? ', …' : ''}); only release metadata may change`,
    );
  if (requirement.kind === 'final') {
    try {
      const testedVersion = JSON.parse(git.readFileAt(pointer.testedCommit, MANIFESTS[0])).version;
      const tested = parse(testedVersion);
      const target = parse(version);
      const isRcOfTarget =
        tested.pre[0] === 'rc' &&
        tested.major === target.major &&
        tested.minor === target.minor &&
        tested.patch === target.patch;
      if (!isRcOfTarget)
        problems.push(`tested commit is version ${testedVersion}, not a ${version}-rc.N candidate`);
      for (const file of MANIFESTS.filter((f) => changed.includes(f)))
        if (
          manifestDiffersBeyondVersion(
            git.readFileAt(pointer.testedCommit, file),
            git.readFileAt(headCommit, file),
          )
        )
          problems.push(`${file} changed beyond its version and Core peer after the tested commit`);
    } catch (error) {
      problems.push(
        `cannot compare the release manifests with the tested commit: ${error.message}`,
      );
    }
  }
  return problems;
}

/**
 * The preflight check. `ctx`: `version`, `headCommit`, `git` (`isAncestor`, `changedPaths`,
 * `readFileAt`), `record` (parsed release-acceptance block), `stability` (collected evidence),
 * `offline`.
 */
export function stabilityCheck(ctx) {
  const id = 'rc-stability';
  const label = 'RC stability evidence (5 × 3 engines, 0 retries)';
  const make = (status, detail) => ({ id, label, status, detail });
  const requirement = stabilityRequirement(ctx.version);
  if (!requirement.required) return make('PASS', `not required — ${requirement.reason}`);
  if (requirement.kind === 'invalid') return make('BLOCKED', requirement.reason);
  let pointer;
  try {
    pointer = parseStabilityPointer(ctx.record?.stability);
  } catch (error) {
    return make('BLOCKED', `invalid stability entry in the acceptance record: ${error.message}`);
  }
  if (!pointer)
    return make(
      'BLOCKED',
      `${ctx.version} requires a passing ${STABILITY_WORKFLOW_PATH} run; the acceptance record names none (stability.runId / stability.testedCommit)`,
    );
  const evidence = ctx.stability;
  if (!evidence) return make('BLOCKED', `run ${pointer.runId} not checked (no GitHub access)`);
  const run = evidence.run;
  if (run) {
    const runProblems = [];
    if (run.path !== STABILITY_WORKFLOW_PATH)
      runProblems.push(`run ${run.id} is "${run.path}", not ${STABILITY_WORKFLOW_PATH}`);
    if (run.event !== 'workflow_dispatch')
      runProblems.push(`run was triggered by ${run.event}, not workflow_dispatch`);
    if (run.headBranch !== 'main')
      runProblems.push(`workflow definition came from "${run.headBranch}", not main`);
    if (run.status !== 'completed') runProblems.push(`run status is ${run.status}`);
    else if (run.conclusion !== 'success') runProblems.push(`run concluded ${run.conclusion}`);
    if (runProblems.length) return make('BLOCKED', runProblems.join('; '));
  }
  if (evidence.error) return make('BLOCKED', evidence.error);
  const reportProblems = validateStabilityReport(evidence.report, {
    commit: pointer.testedCommit,
    runId: pointer.runId,
  });
  if (reportProblems.length)
    return make(
      'BLOCKED',
      `evidence rejected: ${reportProblems.slice(0, 5).join('; ')}${reportProblems.length > 5 ? '; …' : ''}`,
    );
  const binding = bindingProblems({
    requirement,
    pointer,
    headCommit: ctx.headCommit,
    version: ctx.version,
    git: ctx.git,
  });
  if (binding.length) return make('BLOCKED', binding.join('; '));
  return make(
    'PASS',
    `run ${pointer.runId} (${run?.url ?? 'workflow run'}): 5 rounds × chromium, firefox, webkit at ${pointer.testedCommit.slice(0, 12)}, 0 retries, no failure or flaky result${pointer.testedCommit === ctx.headCommit ? '' : '; only release metadata changed since'}`,
  );
}
