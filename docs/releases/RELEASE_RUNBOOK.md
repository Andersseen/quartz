# Release runbook

Executable by a maintainer or coding agent who has not seen this repository before. Every step is tagged:

- **[AUTO]** performed by CI or a script; you only check the result.
- **[MANUAL]** needs a human decision or credential.
- **[IRREVERSIBLE]** publishes to npm or GitHub. npm versions are immutable: there is no rollback, only a new, higher version.

There is exactly one way to publish: the `CI / CD` workflow (`.github/workflows/deploy.yml`) started with `workflow_dispatch`. `pnpm publish:lib` is
disabled on purpose; never run `npm publish` from a workstation.

## How the pipeline guarantees "what was tested is what is published"

```
quality ─┬─ unit-tests
         ├─ e2e-tests
         └─ package ──► release-artifacts (tarballs + release-manifest.json + SHA256SUMS)
                          ├─ consumer-smoke   ┐ install THESE tarballs (re-verified),
                          ├─ consumer-matrix  ├ strict AOT, SSR, hydration, 3 browsers
                          └─ cli-consumer     ┘
all of the above ─► release-acceptance (preflight, no secrets)
                  ─► publish [environment npm-release: waits for a required reviewer]
                       (preflight again in publish mode; downloads the same artifact; builds nothing)
                  ─► release (GitHub)
```

1. `package` builds once (`pnpm build:lib`), runs `pnpm verify:build` (package contract + public API guard), packs both tarballs and writes
   `release-manifest.json` (package, version, source commit, Node/npm, filename, **sha256**, **npm integrity**, exports, peers). The manifest's own
   sha256 is a job output.
2. Every consumer job downloads the artifact and refuses to continue unless the manifest hash equals that job output and
   `release.mjs verify` re-hashes both tarballs and re-inspects their contents. `QUARTZ_RELEASE_ARTIFACTS` makes the consumer harness install those files
   instead of packing `dist/`.
3. `publish` repeats the verification, checks the source commit is an ancestor of `main`, asks the registry what exists (fail closed), then runs
   `npm publish <tarball> --tag <latest|next> --provenance` on the **downloaded files**. A tarball altered after packing fails the hash check.
4. After publishing, each version is read back from the registry and its `dist.integrity` must equal the manifest value; the dist-tag must be correct
   and a pre-release must not hold `latest`.

## 0. Preconditions [MANUAL]

- `main` is green on the last push (`gh run list --branch main --limit 3`).
- Required gates are accepted in the acceptance record for the version (`docs/releases/<version>-acceptance.md`). Manual gates (screen reader,
  genuine Autofill) are either executed or **explicitly waived in writing by the maintainer** — an agent cannot grant the waiver.
- Both packages have an [npm Trusted Publisher](https://docs.npmjs.com/trusted-publishers/) for the protected publish job (§0.1).
  The job runs on a GitHub-hosted runner with Node 24, checks npm is at least 11.5.1, and uses its `id-token: write` permission for OIDC
  authentication and provenance. `GITHUB_TOKEN` is provided by Actions for the GitHub API.
- Repository tooling (pnpm, Vite/Vitest, release and consumer scripts) needs Node `^22.12.0 || >=24`; CI uses Node 22 outside the publish job. Consumer compatibility cells run
  their own Node via `--consumer-node` (see `docs/compatibility.md`).
- `pnpm release:preflight` lists what is still BLOCKED for the candidate (read-only; §2).

### 0.1 One-time GitHub setup [MANUAL — maintainer only]

State verified 2026-12-04: steps 1–4 are done (reviewer `Andersseen`, bypass off, rule `main`). Step 5 is not (`Protect main` ruleset disabled) and step 7 is unverified. The preflight re-reads the environment on every run.

The publish job deploys to the environment `npm-release`. **Until it exists with the protection below, every publication is BLOCKED by the preflight**
(GitHub would otherwise create a referenced environment silently and without protection). An agent must not perform these steps or approve deployments.

1. Settings → Environments → **New environment** `npm-release`.
2. **Required reviewers**: add the maintainer's GitHub _user_ (team-only reviewer lists cannot be verified by the preflight). With a single maintainer,
   leave "Prevent self-review" off, otherwise nobody can approve.
3. Untick **Allow administrators to bypass configured protection rules**.
4. **Deployment branches and tags** → _Selected branches and tags_ → add the rule `main`.
5. Recommended: protect `main` (require a pull request and passing checks). The workflow that publishes is always the one on `main`, so unreviewed workflow
   edits are the remaining way around these gates.
6. Verify (read-only): `gh api repos/{owner}/{repo}/environments/npm-release --jq '{bypass: .can_admins_bypass, branch: .deployment_branch_policy, rules: [.protection_rules[] | {type, reviewers: [.reviewers[]?.reviewer.login]}]}'`
   and `pnpm release:preflight` (the `GitHub environment "npm-release" protection` line must be PASS).
7. In npm, open **Settings → Trusted Publisher → GitHub Actions** on **each** of `@quartz-headless/core` and `@quartz-headless/primitives`. Use owner
   `Andersseen`, repository `quartz`, workflow filename `deploy.yml`, environment `npm-release`, and allow `npm publish`.
   Create the connections when ready to publish: npm expires a new connection if its first successful publication takes longer than two days.
8. After both packages have published through OIDC, remove any obsolete `NPM_TOKEN` secrets from GitHub Actions and revoke unused publishing tokens on npm.

Do not give a coding agent a token that can approve deployments (`POST …/pending_deployments`) or administer the repository. The approval must be a
maintainer's own click in the run's "Review deployments" dialog.

To check both Trusted Publishers from GitHub Actions before a release, dispatch:

```bash
gh workflow run deploy.yml --ref main -f source_ref=main -f publish=false -f verify_npm_oidc=true
```

Approve the **Verify npm Trusted Publishing** job in `npm-release`. The job exchanges the workflow's OIDC identity with npm for each package and
discards the credentials. It writes no package versions, tags or releases. npm still requires a successful publication within two days to validate
a new connection.

### 0.2 Acceptance record format

`docs/releases/<version>-acceptance.md` contains exactly one block read by the preflight:

````markdown
```json release-acceptance
{
  "schema": 1,
  "version": "0.16.1",
  "gates": {
    "manual-screen-reader": { "status": "pending" },
    "autofill-firefox-safari": { "status": "pending", "scope": [] }
  }
}
```
````

| `status`   | Required fields                                                                                                       | Accepted when                                                                                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pending`  | —                                                                                                                     | never (BLOCKED)                                                                                                                                                                                             |
| `executed` | `testedCommit` (full SHA), `date` (YYYY-MM-DD), `tester` (GitHub login); Autofill also `scope: ["firefox", "safari"]` | before `0.17.0`: the gate's rows in `0.17-manual-a11y.md` are `PASS` (screen reader: rows 1–13, Autofill: row 14), and `testedCommit` is an ancestor of the release commit with no `packages/` change since |
| `waived`   | `waiver: { by, date, reason, version }`                                                                               | **only** in the publish job, when `by` approved that run's `npm-release` deployment as a required reviewer; before that it is shown as WAIVED "not yet verified"                                            |

#### Evidence mode from `0.17.0` (review files)

For a candidate `>= 0.17.0`, an `executed` manual gate is accepted **only through review files**, never through a `PASS` typed into the Markdown matrix. The gate lists them:

```json
"manual-screen-reader": {
  "status": "executed", "testedCommit": "<full sha>", "date": "YYYY-MM-DD", "tester": "<github login>",
  "reviews": [{ "file": "docs/releases/evidence/0.17.0/<pairing>.json", "sha256": "<shasum -a 256>" }]
},
"autofill-firefox-safari": { "status": "executed", "...": "same fields", "scope": ["firefox", "safari"], "reviews": [ ... ] }
```

The preflight verifies that every listed file is under `docs/releases/evidence/<version>/`, exists and **matches its recorded sha256** (an edit after listing is rejected), is bound to this candidate (version, installed versions, tarball sha256 equal to the publication manifest, source `release-artifacts`, `sourceCommit` equal to the record's `testedCommit`),
and that the files together cover every required scenario (rows 1–13 and 15–20 for the screen-reader gate; row 14 for Autofill) and every required pairing (Tree rows 15–16 need two pairings). Produce the files with `pnpm review:manual` and check them with
`node scripts/consumer/manual-review.mjs --validate <file…> --version <v>`. Records for versions before `0.17.0` keep the legacy matrix definition and remain valid.

**What invalidates a review (0.32):** different tarball bytes, or any change after the reviewed commit to `packages/`, `consumer/app/`, `consumer/fixtures/<reviewed fixture>/` or `consumer/manual-review/scenarios.json`. Committing evidence and records does not. `README.md` and `LICENSE` ship in the tarballs, so editing them does.

**Trust boundary:** the checks validate form, consistency and binding. The _content_ of a review (what was heard, which recording shows it) is **attested by the tester** and is not independently proven by the pipeline; the human authorization of a release is the
required reviewer's approval of the `npm-release` deployment. Waivers are still maintainer-owned and effective only in the publish job (above).

Only the maintainer edits the decision. An agent records evidence and may prepare the block with `pending`; it never writes `executed` without real results
in the matrix, and never writes a waiver.

### 0.3 RC stability evidence (`-rc.N` and final `1.0.0` only) [MANUAL dispatch → AUTO verification]

V1-REL-04 requires five consecutive full E2E runs of the candidate, three engines, no retries (contract:
[`docs/roadmap/0.26-rc-stability-evidence.md`](../roadmap/0.26-rc-stability-evidence.md)). It is produced only by the dedicated workflow and verified by
the preflight check `rc-stability`. Ordinary `0.x` releases and `-beta.N` are not gated by it (the check reports "not required").

1. Once the candidate commit is on `main` (release PR merged, version `X.Y.Z-rc.N` in both manifests), dispatch the series:

   ```bash
   gh workflow run release-stability.yml --ref main -f source_sha=<full 40-char candidate sha>
   gh run watch <run-id>            # ~1–2 h; fail-fast on the first failing execution
   gh run download <run-id> -n release-stability-evidence   # stability-report.json + summary.md
   ```

2. If it fails, investigate with `release-stability-diagnostics` (per-execution Playwright report, traces, `diagnostics.json`, server log), fix the cause,
   and start a **new** series. Never re-run a single browser or round to "complete" a sequence; a failed run is not evidence.
3. Point the acceptance record at the run (the record only points; the preflight verifies everything through the GitHub API):

   ```json
   "stability": { "runId": "<run id>", "testedCommit": "<the source_sha above>" }
   ```

   Committing this pointer changes only `docs/`, which is allowed after the tested commit. Any change outside `docs/**` and `CHANGELOG.md` after the
   tested commit blocks the candidate (run a new series on the new commit).

4. Final `1.0.0`: reuse the `1.0.0-rc.N` evidence only if the release commit differs from the RC commit by release metadata alone — `docs/**`,
   `CHANGELOG.md`, and in the two package manifests only `version` and the Primitives → Core peer. Any other difference needs a new RC.

The check is BLOCKED for: no pointer, a run that is not `release-stability.yml` dispatched from `main`, not `completed`/`success`, a missing or expired
`release-stability-evidence` artifact (90-day retention: dispatch close to the release), a malformed report, a report for another run or commit, fewer
than five rounds, a missing engine, retries, failures, flaky results or unexpected skips, or package/runtime changes after the evidence.

## 1. Prepare the version [MANUAL → PR]

Branch `chore/release-X.Y.Z` from up-to-date `main`.

| Release           | Version example | Core peer written in Primitives |
| ----------------- | --------------- | ------------------------------- |
| stable minor      | `0.19.0`        | `^0.19.0`                       |
| patch             | `0.19.1`        | `^0.19.1`                       |
| beta              | `1.0.0-beta.1`  | `1.0.0-beta.1` (exact)          |
| release candidate | `1.0.0-rc.1`    | `1.0.0-rc.1` (exact)            |

Only `-beta.N` and `-rc.N` pre-release identifiers are accepted. A caret never silently accepts a pre-release companion, so pre-releases pin exactly.

```bash
# set version in BOTH manifests and the Core peer in Primitives (lockstep), then:
node -e "
const fs=require('fs');const v=process.argv[1];
const peer=/-/.test(v)?v:'^'+v;
for (const [f,fn] of [['packages/core/package.json',p=>{}],['packages/primitives/package.json',p=>{p.peerDependencies['@quartz-headless/core']=peer}]]) {
  const p=JSON.parse(fs.readFileSync(f));p.version=v;fn(p);fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n');
}" 1.0.0-beta.1
pnpm install            # refreshes pnpm-lock.yaml (workspace peer specifiers)
```

Update `CHANGELOG.md` and the acceptance record in the same PR. Open the PR; **do not merge until CI is green**.

## 2. Verify locally before the PR merges [AUTO, run by you]

```bash
pnpm install --frozen-lockfile
pnpm format:check && pnpm lint && pnpm typecheck
pnpm build:lib && pnpm verify:build           # expect: "✓ Public API surface matches docs/api/snapshots"
pnpm release:pack && pnpm release:verify      # expect: "✓ packed X from <sha>" then "✓ artifacts verified"
pnpm release:plan                              # read-only; expect steps "publish" for a new version (see §7 for other outcomes)
pnpm release:preflight                         # read-only acceptance report; exits 1 while anything is BLOCKED (always, locally:
                                               # CI job results and the maintainer approval exist only inside the workflow run)
QUARTZ_RELEASE_ARTIFACTS=$PWD/release-artifacts pnpm verify:consumer:runtime -- --fixture angular-21.2 --project chromium
pnpm test:coverage                             # includes the release rehearsal suite (scripts/**/*.spec.mjs)
```

The rehearsal suite (`pnpm exec vitest run --project quartz-release`) drives the real planning/publishing code against a fake registry and covers:
stable, beta, RC, version already published, partial publication, wrong peer range, hash mismatch, registry/auth/permission/rate-limit failures,
interrupted publish, concurrent writers (same and different artifact), re-run, and GitHub-release metadata failures. Since 0.24 it also covers the
acceptance gate (`scripts/release/acceptance.spec.mjs`: pending review, unaccepted Autofill scope, missing/forged/wrong-run approval, wrong version,
commit or artifacts, unsigned waiver, malformed evidence, skipped or failed consumer jobs, invalid Core peer, registry conflict, missing environment
protection, and recovery through the gate) and the workflow wiring (`workflow-gate.spec.mjs`). It never contacts npm.

## 3. Merge [MANUAL]

Merge the release PR with the manual acceptance gates already recorded by the maintainer. The push to `main` runs the normal validation and deploys the site (`https://quartz-headless.andersseen.dev`). After those jobs pass, a bumped stable lockstep version automatically queues the guarded `CI / CD` publication dispatch for the exact merged SHA. Other pushes and prerelease transitions do not queue publication. The full consumer matrix, preflight and required reviewer approval still gate npm. If main advanced or the dispatch failed, use the manual command below after reviewing the failure.

## 4. Publish [AUTO dispatch or MANUAL start → IRREVERSIBLE]

For an eligible stable version bump, the main CI queues this dispatch automatically. A maintainer can still use the following command for a manual recovery or prerelease. Do not start a duplicate run if an automatic dispatch is already in progress.

```bash
SHA=$(git rev-parse origin/main)
gh workflow run "CI / CD" --ref main \
  -f source_ref="$SHA" -f publish=true -f confirm_version="1.0.0-beta.1"
gh run watch $(gh run list --workflow "CI / CD" --limit 1 --json databaseId --jq '.[0].databaseId')
```

- After every validation job passes, `release-acceptance` runs the preflight. A BLOCKED line fails it and nothing publishes; read the job summary.
- The `publish` job then shows **"Waiting for review"**. A required reviewer of `npm-release` opens the run → _Review deployments_ → checks the preflight
  summary (version, commit, manifest sha256, any waiver signed with their own login) → **Approve**. The publish job re-runs the preflight in publish mode,
  which reads that approval from the GitHub API; without it, or for another version/commit/artifact/run, it stops before npm.
- `confirm_version` must equal the artifact version exactly; otherwise `publish` refuses before any registry write.
- **Eligible source (enforced by the `source` job):** dispatched from `main`; a full 40-character SHA; on main's first-parent history; and only `docs/`, `CHANGELOG.md` or `ROADMAP.md` changed on `main` since. Every job checks out that one SHA. Non-publishing dispatches may name any ref.
- The `publish` job has `concurrency: quartz-npm-release` with `cancel-in-progress: false`; a second dispatch waits instead of racing.
- Stable versions publish to `latest`; `-beta.N`/`-rc.N` publish to `next` and are marked **prerelease** on GitHub. Promoting a pre-release to `latest`
  is a separate deliberate act (§9), never an automatic side effect.

## 5. Verify the publication [AUTO + MANUAL check]

```bash
V=1.0.0-beta.1
RUN=<run-id>                                   # from `gh run list --workflow "CI / CD"`
gh run download "$RUN" -n release-artifacts -D qz-art
cat qz-art/SHA256SUMS
node -e "const m=require('./qz-art/release-manifest.json');console.log(m.sourceCommit);for(const p of m.packages)console.log(p.name,p.integrity)"
npm view @quartz-headless/core@$V dist.integrity dist.attestations --json
npm view @quartz-headless/primitives@$V dist.integrity dist.attestations --json
npm view @quartz-headless/core dist-tags --json   # stable: latest=$V; pre-release: next=$V and latest unchanged
gh release view v$V --json tagName,isPrerelease,targetCommitish,assets
```

The `dist.integrity` values must equal the manifest; `dist.attestations.url` must be present (provenance); the release's tag must resolve to the manifest's
`sourceCommit`.

Then install in a clean project: `npm install @quartz-headless/core@$V @quartz-headless/primitives@$V` (always the exact version for a pre-release) and
build it. Record the run id, tarball sha256 values, GitHub Release URL and npm integrity in the acceptance record.

After a verified publication, update `LATEST_NPM_VERSION` in `src/app/site/site-config.ts` so the website's version badge, install section and footer name the new npm release. It is deliberately a constant, not read from the package manifests, so the site never calls an unpublished version released.

## 6. GitHub Release [AUTO]

The `release` job runs after a verified publication (also on a re-run). It creates `vX.Y.Z[-pre]` at the **validated source commit**, uploads both tarballs,
`SHA256SUMS` and `release-manifest.json`, marks pre-releases as such (and only stable releases as `latest`). It refuses to move an existing tag that
points at another commit and refuses a prerelease-flag mismatch. If it fails after a successful publish, see §8-B.

## 7. Registry reconciliation outcomes (what `plan` / `publish` decide)

| Registry state for the validated version                            | Result                                                           |
| ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| both absent                                                         | publish Core, then Primitives                                    |
| both present, integrity equals manifest                             | verify and exit (idempotent re-run)                              |
| Core present (equal), Primitives absent                             | publish only Primitives (resumes a partial release)              |
| Primitives present, Core absent                                     | **stop**: inconsistent pair                                      |
| either present with **different** integrity                         | **stop**: conflict; exit code 3; never overwrite                 |
| `E401`/`ENEEDAUTH`, `E403`, `E429`, 5xx, network, unexpected output | **stop**: the lookup is ambiguous; nothing is assumed to be free |
| only `E404` ("no such version")                                     | treated as absent                                                |

Exit codes of `scripts/release/release.mjs`: `0` ok, `1` failure, `3` conflict with immutable published content.

## 8. Partial release recovery [MANUAL decision]

Never "just rerun everything" blindly: re-run the **same** dispatch (same `source_ref`, same `confirm_version`) only after reading the failed step.
If anything other than records merged since, a new dispatch of that SHA is refused as stale: use **Re-run failed jobs** on the original run.

| Situation                                    | Action                                                                                                                                                                                                                                                   |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Core published, Primitives failed         | Read the error. If transient (network/rate limit/5xx), re-dispatch with the same inputs: Core is verified and skipped, Primitives is published. If it was auth/permission, fix the token first. If integrity conflict (exit 3), stop and escalate (§12). |
| B. Both published, GitHub Release failed     | Re-dispatch the same inputs (publish verifies/skips, release job retries), or `gh workflow run` again; do not republish npm.                                                                                                                             |
| C. Both published, Cloudflare deploy failed  | Deployment is independent of npm: re-run the failed `deploy` job on the merge commit.                                                                                                                                                                    |
| D. Workflow interrupted mid-publish          | Re-dispatch with identical inputs. The tool re-reads the registry; a publish that landed is recognised by its integrity.                                                                                                                                 |
| E. Re-run of a finished release              | Safe: it verifies both versions and the release, changes nothing.                                                                                                                                                                                        |
| F. Two simultaneous dispatches               | The second waits on the concurrency group; when it runs it finds everything already published and verifies it.                                                                                                                                           |
| G/H. A version exists with different content | Stop. Do not republish. Determine who published it (`npm view <pkg>@<v> --json`), then cut a new patch version (§10).                                                                                                                                    |
| I. A check failed before publish             | Nothing was published. Fix on a branch, merge, dispatch again.                                                                                                                                                                                           |
| J. Registry temporarily unavailable          | The job fails closed. Wait, re-dispatch with identical inputs.                                                                                                                                                                                           |

## 9. Pre-release promotion and rollback alternatives [MANUAL, IRREVERSIBLE]

- Promoting a tested pre-release to `latest` is a **dist-tag** change, not a republish: `npm dist-tag add @quartz-headless/core@1.0.0-rc.2 latest` (and
  Primitives), run by a maintainer with publish rights; record it in the acceptance record. Normally you instead cut the stable `1.0.0` through §1–§6.
- Pointing consumers at a known-good version: `npm dist-tag add @quartz-headless/<pkg>@<good> latest`. This is a mitigation, **not** a rollback: the bad
  version stays installable by exact version.
- `npm deprecate @quartz-headless/<pkg>@<bad> "message"` warns users. `npm unpublish` is not part of this process.

## 10. Hotfix / patch workflow [MANUAL + AUTO]

1. Identify the published version(s) affected (`npm view @quartz-headless/core versions --json`; GitHub Release notes).
2. Reproduce the defect on the published tarballs (a consumer fixture or a minimal repro).
3. Add a regression test that fails before the fix (unit; browser/consumer test if behavior is DOM-dependent).
4. Branch `fix/<topic>` from the tag or `main` commit of the supported release line (never from an unreviewed branch).
5. Implement a **compatible** fix. If it changes a selector, input/output, default, focus/keyboard/ARIA contract or peer range, it is not a patch — see
   `docs/api/FREEZE_POLICY.md` and bump the minor with a migration note.
6. Run `pnpm verify:build` (API guard must pass without `--update`), the affected consumer fixtures and browsers, then the full matrix via CI.
7. Bump both manifests to the next patch (§1), merge, publish (§4). The old tarballs are never modified.
8. Verify with a consumer install of the new version; document the fixed behavior and affected versions in `CHANGELOG.md`.
9. Unsupported Angular/Node versions are not back-supported by a hotfix.

## 11. Audit trail [AUTO + MANUAL]

For every release keep: workflow run URL, the `release-acceptance` and `publish` preflight summaries (with the approving login), source SHA, `release-manifest.json` and `SHA256SUMS` (attached to the GitHub Release and the run artifact for 30
days), npm integrity values and provenance attestation, the acceptance record (`docs/releases/<version>-acceptance.md`) and the `docs/ai/STATE.md` entry.

## 12. Failure escalation

Stop and hand over to the repository owner (do not improvise) if: exit code 3 (immutable content differs), an `E403` on a scope you should be able to
publish to, provenance rejected, a tag that points to another commit, or Core/Primitives on the registry disagree. Include the run URL, the
`plan` output and `npm view <pkg>@<v> --json` for both packages.

## 13. Maintainer handoff checklist (first publication of `0.17.0`)

Who: **[agent]** a coding agent may run it; **[tester]** a person with the assistive technology; **[maintainer]** repository owner; **[IRREVERSIBLE]**.

1. **[agent]** Validate the final merged commit, publishing nothing:
   ```bash
   git fetch origin && SHA=$(git rev-parse origin/main)
   gh workflow run deploy.yml --ref main -f source_ref="$SHA" -f publish=false -f confirm_version=0.17.0
   ```
   Wait for success. A green `release-acceptance` job here is advisory; read its summary.
2. **[agent or tester]** Obtain the verified artifacts (needs `gh` read access; artifacts expire after 30 days):
   ```bash
   pnpm release:candidate --commit "$SHA" --version 0.17.0
   ```
3. **[tester]** From that commit, serve them (no Docker needed), and open the review index it prints:
   ```bash
   git switch --detach "$SHA" && pnpm install --frozen-lockfile
   QUARTZ_RELEASE_ARTIFACTS=release-artifacts/candidate-${SHA:0:12} pnpm review:manual
   ```
   The page must show the hosted run, commit `$SHA`, "checkout clean" and the hashes printed in step 2.
4. **[tester]** Screen-reader rows 1–13 and 15–20.
5. **[tester]** Row 14 with genuine Firefox **and** Safari Autofill.
6. **[tester]** Tree rows 15–16 with both pairings: macOS VoiceOver, and NVDA or JAWS on Windows (use the same downloaded artifacts and commit).
7. **[tester]** Download one review JSON per pairing. Put them and their recordings under `docs/releases/evidence/0.17.0/`.
8. **[agent or tester]** Check them, list them in `0.17.0-acceptance.md` with `shasum -a 256`, set `testedCommit` to `$SHA`, and merge that records-only pull request:
   ```bash
   node scripts/consumer/manual-review.mjs --validate docs/releases/evidence/0.17.0/*.json --artifacts release-artifacts/candidate-${SHA:0:12}
   ```
   Then repeat step 1 on the new `main` head and confirm the summary shows both manual gates `PASS`. To check the rebuild yourself, download it with step 2 and run
   `node scripts/release/release.mjs compare --dir <first> --other <second>`.
9. **[maintainer]** Confirm the `npm-release` protection (§0.1) and decide on `main` protection.
10. **[maintainer]** Confirm the Trusted Publisher on **both** npm packages (§0.1 step 7). A new connection expires if unused for two days.
11. **[maintainer] [IRREVERSIBLE]** Start publication with the new head:
    ```bash
    gh workflow run deploy.yml --ref main -f source_ref="$(git rev-parse origin/main)" -f publish=true -f confirm_version=0.17.0
    ```
12. **[maintainer] [IRREVERSIBLE]** Read the preflight summary (version, commit, manifest sha256), then approve that deployment yourself. An agent never approves.
13. **[agent]** Verify integrity and provenance (§5).
14. **[agent]** Update the website and documentation to the published version (§5, last paragraph; `0.17.0-acceptance.md` "After publication").
