# STATE — Current Project Status

## 0.22.0 published (2026-12-31)

npm `latest` is 0.22.0 (Core and Primitives), from `7eb6346`. Behaviour fixes only, no API change. Both manual gates were waived, not executed ([record](../releases/0.22.0-acceptance.md)). Owed: screen-reader and Autofill review, and a longer registry confirmation window in `scripts/release/publish.mjs`.

## 0.21.0 published (2026-12-24)

npm `latest` is 0.21.0 (Core and Primitives), from `bbdcbac`. Both manual gates were waived, not executed ([record](../releases/0.21.0-acceptance.md)). Owed: screen-reader and Autofill review, and a longer registry confirmation window in `scripts/release/publish.mjs`.

## 0.20.0 published (2026-12-22)

npm `latest` is 0.20.0 (Core and Primitives), tag `v0.20.0` at `e1c372e`. Owed: screen-reader and Autofill review (rows 3 and 5 first), and a longer registry confirmation window in `scripts/release/publish.mjs`.

## 0.20.0 manual gates waived by the maintainer (2026-12-22)

Both manual gates are `waived` in [the acceptance record](../releases/0.20.0-acceptance.md), pending the maintainer's `npm-release` approval. No screen-reader or Autofill review was run; rows 3 and 5 are unverified with assistive technology and stay owed after publication.

## 0.20.0 final accessibility remediation (2026-12-22)

Branch `fix/quartz-0.20-final-accessibility-remediation` from `main` `52b9706`. Fixed duplicate popup ids on wrapped Select/Combobox listboxes; corrected manual rows 3 (Select focus model) and 5 (Combobox steps). No Combobox scheduling defect reproduced; default delay unchanged. Manual gates **pending** and every earlier result is historical. Record and checklist: [remediation](../releases/0.20.0-accessibility-remediation.md).

## 0.40 Native overlay interactions — engineering milestone, prepares npm 0.20.0 (2026-12-18)

Branch `feat/quartz-0.40-native-overlay-interactions` from `main` `c5783dd`. **npm serves `0.19.0`** (tag `v0.19.0`); `0.20.0` is an unpublished candidate (manifests bumped, nothing published or tagged). Manual screen-reader and Autofill gates for 0.20.0 are **pending** (the 0.19.0 waiver does not carry over).

- Internal interaction scheduler; Popover `showDelay`/`hideDelay`; Menu `triggers`/`showDelay`/`hideDelay`/`openWithoutFocus()`; trigger no longer an outside press for its own menu. API guard vs the real 0.19.0: 0 BREAKING, 24 ADDITIVE.
- Published baseline moved to 0.19.0 (`docs/api/baselines/0.19.0`, `version-context.json`, site constant, README, compatibility); stale 0.17.0 "latest" references corrected; upgrade harness now 0.19.0 → 0.20.0 with no migration steps.
- Record: [spec](specs/0.40-native-overlay-interactions.md), [roadmap](../roadmap/0.40-native-overlay-interactions.md), [acceptance](../releases/0.40-acceptance.md), [0.20.0 acceptance](../releases/0.20.0-acceptance.md), [Volt UI handoff](../integrations/volt-ui-0.40-handoff.md).
- Open, maintainer-owned: manual gates, API freeze, publication approval. WebKit not runnable on the authoring host.

## npm 0.19.0 release candidate

The 0.19.0 candidate consolidates milestones 0.37–0.39 after the merge of PR #85 (`c9cb9d1`).
The never-published 0.18.0 candidate is superseded; npm remains on 0.17.0 until publication is verified.
See [release acceptance](../releases/0.19.0-acceptance.md). Manual gates remain pending.

The records below describe historical milestone states.

## 0.39 Consumer-driven interaction contracts — engineering milestone, intended npm 0.19.0 (2026-12-16)

Branch `feat/quartz-0.39-consumer-interaction-contracts` from `main` `eca59d6`. npm serves `0.17.0`; `0.18.0` is an unpublished candidate on `main` (package manifests unchanged on this branch, no tag, nothing published). `0.19.0` is the intended target; release sequencing and baseline reconciliation are **pending the maintainer** — do not merge this over the unpublished 0.18.0 candidate without approval.

- Fixes in Quartz for the eight Volt UI findings that were real defects: Combobox popup anchor (`qzComboboxAnchor` / `overlayAnchor`), Combobox query/caret overwrite, Select listbox registration across openings, Menu sibling-template submenu ownership, Menu deferred-focus race, overlay wrapper measuring by content. Two menu event behaviours (`stopPropagation`, `closed` on destroy) were classified as intentional contracts and pinned. The 18 omitted Volt inputs are classified in the handoff; none implemented.
- API guard: 0 BREAKING, 7 ADDITIVE (snapshots and inventory updated). Record: [spec](specs/0.39-consumer-interaction-contracts.md), [roadmap](../roadmap/0.39-consumer-interaction-contracts.md), [acceptance](../releases/0.39-acceptance.md), [Volt UI handoff](../integrations/volt-ui-0.39-handoff.md).
- Open, maintainer-owned: manual screen-reader and Autofill gates, API freeze decision, 0.18.0 publication and 0.19.0 sequencing. WebKit was not run on the authoring host (missing system libraries); the hosted workflow is responsible.

## npm 0.18.0 release candidate

npm serves `0.17.0`; both package manifests prepare `0.18.0` with the 0.37 and 0.38 milestones.
The website and version reference use the npm 0.17.0 baseline. See [0.18.0 release acceptance](../releases/0.18.0-acceptance.md)
for the outstanding gates.

## 0.38 Native screen reader checks (2026-12-12)

Based on main `c0fed82` (0.37 merged). The on-demand GitHub Actions workflow runs native VoiceOver
and NVDA checks for Toast, Tooltip and Overlay, with a speech-capture control and JSON evidence.
npm 0.17.0 is the latest published release. The 0.18.0 package bump and release acceptance are a
follow-up. See the [0.38 run and evidence guide](../releases/0.38-acceptance.md).

## 0.37 Accessibility audit remediation (2026-12-12)

Branch `feat/quartz-0.37-a11y-audit-remediation` from `main` `533a693`. Closes the 46 distinct findings
of the assisted WCAG 2.2 AA audit `20261212-quartz-headless` (library: tooltip, combobox trigger,
toast default, splitter handle, virtual scroll usage; site: demos, playground, theme token), and the 12
findings the cross-browser run `20261212-quartz-headless-browsers` reproduced in Firefox and WebKit,
now guarded in the three engines by `e2e/a11y-audit-037.spec.ts`. Public API
unchanged; three behaviour changes await the maintainer's decision. Still the unpublished `0.17.0`
candidate; screen-reader rows pending. See the [spec](specs/0.37-accessibility-audit-remediation.md)
and the [acceptance record](../releases/0.37-acceptance.md).

## 0.36 Virtualized selection and notification lifecycle

See the [acceptance record](../releases/0.36-acceptance.md) for evidence.

## 0.35 Advanced overlay and consumer interaction contracts

Based on main `18b8f39`. Core and Primitives remain an unpublished 0.17.0 candidate.
The overlay options, maintained boundaries and verification status are in the
[0.35 acceptance record](../releases/0.35-acceptance.md).

# 0.34 Consumer runtime reliability and integration diagnostics — engineering milestone, NOT an npm release (2026-12-11)

Branch `feat/quartz-0.34-consumer-runtime-reliability` from `main` `5f5d07a` (PR #75 merged; post-merge run `48734196576` green). Record: [spec](specs/0.34-consumer-runtime-reliability.md), [roadmap](../roadmap/0.34-consumer-runtime-reliability.md), [acceptance](../releases/0.34-acceptance.md).

- Root cause of the local WebKit timeouts since 0.25/0.31 (reproduced, Quartz-free probe): macOS WebKit (Playwright 1.59, `webkit-2272`) stops starting navigations after 63 pages in one browser process; the 64th `page.goto` sends no request and a following `browserContext.close` can hang. Linux WebKit (pinned image) is unaffected. Both suites now use a page-budgeted worker browser (`e2e/support/browser-lease.ts`, WebKit 40 pages per process). No retry or timeout change.
- Runtime consumer: identity-verified SSR server (`127.0.0.1` for browsers, `localhost` verified alias), readiness = real hydration (no `[ngh]`/`[jsaction]` left, no `networkidle`), evidence `quartz-consumer-run/1` written for passed, failed and interrupted runs and checked in CI (`run-evidence.mjs verify`). `quartz doctor` reports a consumer's installed environment.
- Package bytes unchanged; no public API change. Latest published `0.16.0`; candidate `0.17.0`; API **not frozen**; manual gates, Trusted Publishing verification, `main` protection, publication and adopters pending (maintainer-owned).

# 0.33 Developer experience, version-aware docs, adoption readiness — engineering milestone, NOT an npm release (2026-12-10)

Branch `feat/quartz-0.33-developer-experience-adoption-readiness` from `main` `bd68484` (PRs #72 (0.32), #73 (OIDC verification), #74 (WebKit menu race) integrated). Main runs: `47307509172` (#72) green; `47328806143` (#73) **failed**, the WebKit backdrop race fixed by #74; `47347042510` (#74) green; scheduled `47844718083` green, with Trusted Publishing verification skipped (not verified). Record: [spec](specs/0.33-developer-experience-adoption-readiness.md), [roadmap](../roadmap/0.33-developer-experience-adoption-readiness.md), [acceptance](../releases/0.33-acceptance.md).

- The docs mark what `0.16.0` lacks and what behaves differently in it, from one record (`docs/api/version-context.json`) checked by `pnpm docs:versions:check`. Examples are files in `examples/`, compiled and driven against npm `0.16.0` and the candidate (`pnpm verify:adoption`). The CLI refuses candidate source next to a published Core (exit 7).
- Package bytes unchanged (candidate tarballs identical at start and end). Latest published `0.16.0`; candidate `0.17.0`; API **not frozen**; manual gates, publication and adopters pending (maintainer-owned).

# 0.32 Release evidence integrity — engineering milestone, NOT an npm release (2026-12-04)

Branch `feat/quartz-0.32-release-evidence-integrity` from `main` `31c9380` (PRs #70, #71 integrated; run `47292706690` green). Record: [acceptance](../releases/0.32-acceptance.md).

- Reviews are bound to the publication tarball hashes; `pnpm release:candidate` fetches the hosted candidate; one `source` job pins every checkout. Package bytes unchanged.
- `npm-release` is configured. Pending, maintainer-owned: manual screen-reader and Autofill gates, `main` protection, Trusted Publisher confirmation, publication, API freeze. Handoff: `RELEASE_RUNBOOK.md` §13.

# CI: browser jobs run in the Playwright image (2026-12-04)

The `main` runs of PR #69 and #70 failed because `playwright install --with-deps webkit` spent the shard's 30 minutes downloading apt packages; no test ran. Every browser job (`CI / CD` and release stability) now runs in the digest-pinned `mcr.microsoft.com/playwright` image. Upgrading `@playwright/test` means updating the image tag and digest in both workflows (`workflow-gate.spec.mjs` enforces the match).

# 0.31 Distribution accuracy, Toast focus return, release integrity — engineering milestone, NOT an npm release (2026-12-03)

Branch `feat/quartz-0.31-distribution-accessibility-assurance` from `main` `0f96b15` (PR #69, npm Trusted Publishing). The 0.30 post-merge run `47136533324` **failed** (Firefox NavigationMenu, a test race; diagnosed in the [roadmap](../roadmap/0.31-distribution-accessibility-assurance.md)). Record: [acceptance](../releases/0.31-acceptance.md).

- Toast returns focus after removal while focused; candidate stays `0.17.0` (0 BREAKING / 7 ADDITIVE). Published stays `0.16.0` (Angular 21.2 tested; Angular 22 does not install).
- Actions SHA-pinned. ng-packagr export warnings kept and explained.
- Pending, maintainer-owned: manual screen-reader and Autofill gates, `npm-release` environment, `main` protection, npm Trusted Publisher connections, API freeze.

# 0.30 Pre-publication API cleanup — engineering milestone, NOT an npm release (2026-12-03)

Branch `feat/quartz-0.30-prepublication-contract-cleanup` from `main` `622669d` (0.29 integrated: PR #67, post-merge workflow `47082872245` green). Record: [spec](specs/0.30-prepublication-api-cleanup.md), [roadmap](../roadmap/0.30-prepublication-api-cleanup.md), [acceptance](../releases/0.30-acceptance.md).

- Four never-published implementation members internalized; `qzOverlayTrigger` sets no `aria-haspopup`; the splitter ignores modified keys.
- npm candidate `0.17.0`: 0 BREAKING / 7 ADDITIVE against published `0.16.0`. Latest published: `0.16.0`. API: **not frozen**.
- Open decisions and human gates: [V1 decision register](../api/v1-scope.md#v1-decision-register). Nothing accepted, waived or published.

# 0.29 Core foundation contracts — engineering milestone, NOT an npm release (2026-12-03)

**Integrated:** PR #67, `main` `622669d`. Developed from `main` `61a07c2` (0.28 integrated: PR #66, workflow `46961305475` green; nothing published). No component or public member added.

- Eleven Core defects fixed with regressions ([spec](specs/0.29-core-foundation-contracts.md)); composition proven through installed packages at `/core-contracts`; contract matrix and limitation classes in the [0.29 roadmap](../roadmap/0.29-core-foundation-contracts.md); results in [acceptance](../releases/0.29-acceptance.md).
- npm candidate: still `0.17.0`, repacked with these fixes. Latest published: `0.16.0`. API: **not frozen**.
- Pending, maintainer-owned: manual screen-reader scenarios, genuine Firefox/Safari Autofill, `npm-release` environment, branch protection enforcement, two external integrations, first hosted RC stability run, the decisions in `v1-scope.md`.

# 0.28 Release consolidation & final API contracts — engineering milestone, NOT an npm release (2026-12-02)

Branch `feat/quartz-0.28-release-consolidation`. **Prepares npm `0.17.0`** (lockstep, Primitives peers Core `^0.17.0`); **nothing is published, tagged or released.** Latest published stays `0.16.0`; `0.17.0` is a candidate; the unpublished `0.16.1` candidate is superseded;
the API is a freeze candidate, **not frozen**. Record: [spec](specs/0.28-release-consolidation.md), [roadmap](../roadmap/0.28-release-consolidation.md), [acceptance](../releases/0.28-acceptance.md), [0.17.0 acceptance](../releases/0.17.0-acceptance.md),
[compatibility report](../releases/0.17.0-compatibility-report.md), [migration guide](../../src/content/docs/migration/upgrading-to-0-17.md).

- **Against the real npm 0.16.0 tarballs:** 0 BREAKING, 11 ADDITIVE, every observable behaviour change classified (baseline stored in `docs/api/baselines/0.16.0`).
- **Contracts closed:** Navbar trigger no longer claims `aria-haspopup`; Tree selection is an explicit, tested contract; accidental public API is documented, nothing removed ([`accidental-public-api.md`](../api/accidental-public-api.md)).
- **Manual gates are executable:** per-pairing review files (scenarios 1–13 and 15–20) validated by `manual-review.mjs --validate`, bound to the candidate by preflight; evidence content is **attested by the tester**, never proven. **Still PENDING: no human ran a screen reader or genuine Autofill.**
- **Upgrade proof:** `pnpm verify:consumer:upgrade` (published 0.16.0 → candidate tarballs, Angular 21.2 and the 21.2-min cell on Node 20.19.0); Angular 22 verified as a clean install. It found two 0.16.0 defects now documented as fixed (nested Tree keyboard, SSR ids).
- **CLI consumer incident (0.27):** the failure mechanism was reproduced and the harness is now identity-verified; **the root cause of the original 0.27 occurrence is not proven.**
- **Still open (maintainer/human):** approve `0.17.0` (supersedes `0.16.1`), execute or waive the manual gates, API freeze decision, `npm-release` environment, first guarded publication, then the post-publication website/README updates listed in `0.17.0-acceptance.md`.

---

# 0.27 Public surface hardening & V1 contract closure — engineering milestone, NOT an npm release (2026-12-02)

Branch `feat/quartz-0.27-public-surface-hardening` from synchronized `main` `63d8da676c0b29c73aed7515278ca63be35276b9` (PR #64 merge; post-merge workflow `46471491247` green, Pages deployed, nothing published).
**Versions unchanged:** latest published `0.16.0`; manifests the prepared, unpublished `0.16.1`. API: freeze candidate, not frozen; 0.27 adds 0 BREAKING / 3 ADDITIVE. Record: [spec](specs/0.27-public-surface-hardening.md),
[roadmap](../roadmap/0.27-public-surface-hardening.md), [acceptance](../releases/0.27-acceptance.md), [v1 scope](../api/v1-scope.md).

- **Five non-Volt families audited** (Virtual Scroll, Drag & Drop, Tree, Navbar, Stepper): 19 reproduced defects fixed, each with a regression that fails on the 0.26 code (roadmap §1). Recommendations in `v1-scope.md`: Virtual Scroll, Drag & Drop (as
  pointer infrastructure) and Stepper — suitable with a narrow contract; Tree — conditional on manual screen-reader evidence; Navbar — conditional on a freeze-review decision about `aria-haspopup="menu"`. **No family is accepted, excluded or frozen.**
- **Installed-package evidence:** `consumer/app` route `/surface` + `consumer/e2e/surface.spec.ts` (strict AOT, SSR, hydration, three engines, axe, real pointer-driven native drags). Not a Volt row; absent from `consumer/evidence-map.json`.
- **0.26 acceptance record:** the original was never committed and is unrecoverable; `docs/releases/0.26-acceptance.md` is a clearly-labelled reconstruction from verifiable facts. **The first hosted five-round stability run has not been executed** (workflow registered, zero runs).
- **`AccordionItemDirective.blurredThisTask`:** analysed (roadmap §4), unchanged; recommendation recorded.
- **Still open (maintainer/human):** API freeze decision (incl. the 0.25/0.27 additions and `blurredThisTask`), manual screen-reader rows 1–13 and Autofill row 14 PENDING, decisions on the five families, `npm-release` environment + branch protection,
  first hosted five-round run on the RC candidate, first guarded publication, two independent external integrations.

# 0.26 RC stability evidence & release confidence — engineering milestone, NOT an npm release (2026-11-30)

Branch `feat/quartz-0.26-rc-stability-evidence` from synchronized `main` `7668388d40c0507311c2d5031ab6e25973248686` (PR #63 merge).
**Versions unchanged:** latest published `0.16.0`; manifests the prepared, unpublished `0.16.1`. API: freeze candidate, not frozen; 0.26 changes
no public API. Record: [spec](specs/0.26-rc-stability-evidence.md), [roadmap](../roadmap/0.26-rc-stability-evidence.md),
[acceptance](../releases/0.26-acceptance.md).

- **Firefox catalogue flake explained and fixed:** a late Inter web-font swap (Google Fonts, `display=swap`) moved the cards ~60 px after
  hydration; a click whose pointer-down/up straddled the paint was lost. Reproduced deterministically in all three engines. `gotoReady` now waits
  for `document.fonts.status === 'loaded'` (`waitForFonts`); regression in `e2e/readiness.spec.ts` fails on the old contract in all engines.
- **Five-round stability runner:** `pnpm e2e:stability` (`scripts/e2e/stability.mjs`, logic in `stability-lib.mjs`) — 5 rounds × Chromium,
  Firefox, WebKit, CI profile, 0 retries, one commit, one validated build, fail-fast, schema-1 JSON report.
- **Hosted workflow:** `.github/workflows/release-stability.yml` (dispatch only, `contents: read`, input `source_sha`), artifacts
  `release-stability-evidence` + `release-stability-diagnostics`. Not on the PR critical path.
- **Preflight:** new `rc-stability` check (`scripts/release/stability-evidence.mjs`) — required for `-rc.N` and final `1.0.0`, verified through the
  GitHub API and the downloaded report; 0.x and betas report "not required".
- **Still open (maintainer/human):** first hosted five-round run (can only be dispatched once the workflow is on `main`), manual screen-reader rows
  1–13 and Autofill row 14 PENDING, API freeze, `npm-release` environment + branch protection, first guarded publication, two external integrations.

# 0.25 Assistive technology & accessibility contracts — engineering milestone, NOT an npm release (2026-11-30)

**Integrated (reconciled in 0.26):** PR #63 merged by the maintainer on 2026-11-30 as `main` `7668388d40c0507311c2d5031ab6e25973248686`; post-merge
`CI / CD` run [`46395525596`](https://github.com/Andersseen/quartz/actions/runs/46395525596) **success** (Quality, Unit Tests, Build and pack, Consumer
Smoke, E2E Chromium/Firefox/WebKit, E2E aggregate) and **Deploy to Cloudflare Pages: success**. npm publication, the release-acceptance preflight and the
GitHub Release were **skipped** (push event, by design): nothing was published. 0.25 is integrated, not formally accepted (manual gates pending).

Branch `feat/quartz-0.25-accessibility-contracts` from synchronized `main` `dc40b0406d1f24b9133ea108a86c9ea600391322` (PR #62 merge; post-merge workflow
`45977898831` green). **Versions unchanged:** latest published `0.16.0`; manifests the prepared, unpublished `0.16.1`. API: freeze candidate, not frozen;
0.25 adds 0 BREAKING / 6 ADDITIVE (Primitives only). Record: [spec](specs/0.25-accessibility-contracts.md),
[roadmap](../roadmap/0.25-accessibility-contracts.md), [acceptance](../releases/0.25-accessibility-acceptance.md).

- **Combobox:** `qzComboboxStatus` (`ComboboxStatusDirective`) — polite, atomic region with a settled `status()`/`count()` snapshot (300 ms default,
  silent during IME composition and while closed, no duplicates); `ComboboxDirective.optionCount`. Text is consumer-owned (localizable).
- **FormField:** `aria-invalid` under Angular Forms = invalid && (touched || dirty) (`showInvalid()`); rendered errors always referenced; parts owned by
  the nearest field. No automatic `role="alert"`; the guide gives the per-scenario choice.
- **Toast:** live region is `.qz-toast__body` (message only), attached empty then filled; actions/close outside; `closeLabel`.
- Audit of manual rows 1–13 recorded in the roadmap; InputOTP/FileUpload semantics tests added; CLI registry completeness fixed (combobox, listbox,
  select). Manual-review scenarios now carry browser, AT and evidence requirements.
- **Still open (maintainer/human):** manual screen-reader rows 1–13 and Autofill row 14 PENDING (Firefox/Safari genuine autofill unverified), API freeze
  decision, `npm-release` environment + branch protection (RELEASE_RUNBOOK §0.1), first guarded publication. 0.25 merged before 0.16.1 was
  published, so a 0.16.1 built from current `main` carries the 0.25 additions — maintainer decision recorded as open in `docs/releases/0.16.1-acceptance.md`.

# 0.24 Consumer toolchain boundary & release acceptance enforcement — engineering milestone, NOT an npm release (2026-11-27)

Branch `feat/quartz-0.24-release-readiness` from synchronized `main` `30764e5fc567c005d637ad787a72143735966797` (PR #61 merge). **Versions:** latest
published `0.16.0` (npm + GitHub release `v0.16.0`); manifests are the prepared, **unpublished** `0.16.1` candidate (maintainer's patch decision of
2026-11-16, unchanged). API: freeze candidate, not frozen (published-0.16.0 comparison 0 BREAKING / 2 ADDITIVE: `QzIdGenerator`,
`AccordionItemDirective.blurredThisTask`). Record: [roadmap](../roadmap/0.24-release-readiness.md), [acceptance](../releases/0.24-readiness-acceptance.md).

- The weekly Node 20.19.0 consumer failure was repository Vitest crashing in a Node `require(esm)` race while loading the CJS-bundled `vitest.app.config.ts`,
  before any Angular step ran. Repository tooling now runs on Node `^22.12 || >=24` (`scripts/toolchain.mjs`). Consumers run on their cell's Node via
  `run.mjs --consumer-node/--expect-consumer-node`, and fixtures come from `scripts/consumer/playground-fixtures.mjs` (real `DOC_PLAYGROUNDS`, Vite module
  runner, hash- and freshness-verified).
- `pnpm release:preflight` and the `release-acceptance` / `publish` jobs enforce the manual gates (`json release-acceptance` block in the acceptance
  record) and require a required reviewer's approval of the run's `npm-release` deployment, read from the GitHub API. Waivers count only when signed by an
  approving reviewer.
- **Maintainer action required:** the `npm-release` environment does not exist and `main` is unprotected (read 2026-11-27). Publication stays BLOCKED until
  RELEASE_RUNBOOK §0.1 is done. 0.16.1 gates still pending: manual screen-reader matrix, Firefox/Safari Autofill, maintainer decision.

# 0.23 Public contract and playground compilation — engineering milestone, NOT an npm release (2026-11-04)

Branch `feat/quartz-0.23-contract-verification` starts from synchronized `main` at `c378b815af5f018d8b0830d721b826aebf2f3959`. The API guard now canonicalizes semantic union member order while preserving overload, tuple and object-member order. The installed-tarball consumer harness compiles actual generated Component examples (18 variants across nine families) with strict Angular AOT and exercises negative compiler cases. Package versions remain `0.16.0`; nothing was published and no formal freeze or beta decision was made. Record: [roadmap](../roadmap/0.23-contract-verification.md), [acceptance](../releases/0.23-contract-acceptance.md). Final local/CI evidence is updated in the acceptance record.

# 0.22 Playground accuracy & code examples — DX engineering milestone, NOT an npm release (2026-11-02)

Branch `feat/quartz-0.22-playground-dx` (from main `ba736b0`). **No package version changed (still `0.16.0`), nothing was published, the API is a freeze candidate (not frozen), no 1.0 beta exists, the manual screen-reader matrix is still pending, and 0.17–0.19 still need their formal acceptance.** The escaped-markup defect below is **fixed**: playground usage code is now built by a Quartz-owned serializer (`src/app/docs-playgrounds/usage.ts`, generators in `usage-code.ts`, contract tests in `usage-code.spec.ts` run against the real `DOC_PLAYGROUNDS`, browser tests in `e2e/playground-code.spec.ts`). Record: [roadmap](../roadmap/0.22-playground-dx.md), [acceptance](../releases/0.22-playground-acceptance.md).

# Components area separated from the docs — website work, NOT an npm release (2026-11-02)

Same branch (`feat/website-plasma-hero`). `/components` (catalogue) and `/components/:slug` (one prerendered page per catalogue entry, 46) are for seeing and trying components; `/docs` keeps installation, guides and the reference (API, keyboard, accessibility contract). A component page (`src/app/pages/component-detail.page.ts`, explicit route in `app.config.ts`, prerendered from `CATALOGUE` in `vite.config.ts`) renders the same Doqs playground (`DoqPlaygroundComponent`, wrapped in `.doq-root.qz-doq-embed` for its theme variables) and `DOC_DEMOS` examples as the docs, plus install/import, a sidebar and previous/next. `src/app/site/showcase.ts` maps slug → demos/playground and `showcase.spec.ts` fails when it drifts from the Markdown directives. Catalogue cards, the landing wall and use-case chips open component pages; each card keeps "Docs" and "API" links. `PageSeoService.apply()` returns its own revert for pages that change content without being destroyed. E2E: `e2e/component-pages.spec.ts`; the discovery journeys in `docs.spec.ts` now go catalogue → component page → documentation.

Known, pre-existing: several playground usage snippets show escaped markup (`&lt;div qzSliderTrack&gt;…`) because `docs-playgrounds/registry.ts` passes child markup as `formatDoqUsage(..., { text })`, which Doqs escapes. Visible in the docs and on component pages alike.

# Landing hero "Quartz plasma" — website work, NOT an npm release (2026-11-02)

Branch `feat/website-plasma-hero` (from main `24bb8b1`). No package version changed, nothing published. The landing hero is now a full-viewport WebGL2 background (`src/app/pages/home/components/hero/hero-plasma.component.ts` + `plasma-shader.ts`, no dependency): satin folds that turn towards the pointer, and a lens that reveals the same field as contour lines and a grid ("structure, not skin"). Decorative (`aria-hidden`), nothing while prerendering, still frame under `prefers-reduced-motion` and on slow GPUs (frame-time probe), CSS backdrop only on software renderers (SwiftShader/llvmpipe — headless CI browsers take this path; the host exposes `data-mode` = animated/still/fallback), paused off-screen/hidden tab, CSS backdrop without WebGL2. Rest of the landing redesigned: shared `app-section-heading`, `app-home-playground` ("One behaviour. Any skin." — the Slider + Switch demo with four class-map skins chosen by a Quartz ToggleGroup), fixed-height Preview/Code stage (`app-demo-showcase`, no layout jump), architecture layer stack, `app-home-primitive-wall` (whole catalogue by category), use-case bento with wireframe sketches, DX cards with concrete artefacts, terminal-style install, closing `app-home-cta`. Landing CSS lives at the end of `src/tailwind.css`. E2E: `home`, `components`, `docs` on Chromium and Firefox locally; WebKit not run locally (host limitation, see 0.21).

# 0.21 Deterministic E2E & browser reliability — E2E engineering milestone, NOT an npm release (2026-11-02)

Branch `feat/quartz-0.21-e2e-reliability` (from main `616af80`). **No package version changed (still `0.16.0`), nothing was published, the API is a freeze candidate (not frozen), no 1.0 beta exists, the manual screen-reader matrix is still pending, and 0.17–0.19 still need their formal acceptance.** "0.21" names this E2E milestone only. Record: [roadmap](../roadmap/0.21-e2e-reliability.md), [acceptance](../releases/0.21-e2e-acceptance.md).

What exists: a readiness contract (`e2e/support/readiness.ts`: hydration via the `ngh` annotations, heading, settled demos) replacing every `networkidle` in `e2e/`; first-failure diagnostics (`e2e/support/test.ts` attaches `diagnostics.json`; traces retained on failure even with 0 retries); `scripts/e2e/serve.mjs` (never serves partial output, no overlapping builds) and a hardened `scripts/preview-static.mjs` (a malformed URL used to kill the server); named profiles `pnpm e2e:ci` / `e2e:focused` / `e2e:stress` (retries 0 everywhere); fixes for the `e2e-navigation` static `data-ready`, the Toolbar reorder race and the RTL-submenu geometry race. The first retry-free Linux CI run (all three engines) found one genuine library race, now fixed internally with a unit-test reproduction: the Combobox's post-typing "re-activate first option" frame could undo an `ArrowDown` (it was hidden by `retries: 2`). **Local WebKit could not launch on the author's oversubscribed macOS host (evidence in the acceptance record); WebKit is verified by CI on Linux, not claimed locally.** The five-consecutive-retry-free-runs RC gate is unchanged and not satisfied by this milestone.

# 0.20 Website experience — website engineering milestone, NOT an npm release (2026-10-31)

Branch `feat/quartz-0.20-website-experience` (from main `005aacb`). **No package version changed (still `0.16.0`), nothing was published, the API is a freeze candidate (not frozen), no 1.0 beta exists, and the manual screen-reader matrix is still pending.** "0.20" names this website milestone only; there is no `@quartz-headless/*@0.20.0`. Record: [roadmap](../roadmap/0.20-website-experience.md), [website acceptance](../releases/0.20-website-acceptance.md).

What exists: redesigned landing page (hero with a real Slider + Switch demo and Preview/Code tabs whose code is the demo's own source via `?raw`, a lazy Dialog + Select composition demo, Core-vs-Primitives, use cases, DX, install with npm/pnpm and honest clipboard handling, accurate footer), a searchable/filterable catalogue at `/components` covering every documented Core and Primitives page (`src/app/site/catalogue.ts`, validated against docs and the API snapshots), an accessible header/mobile menu, per-route metadata (`PageSeoService`), `robots.txt` + `sitemap.xml` (`scripts/generate-sitemap.mjs`), website design tokens in `src/tailwind.css`, and extended E2E (`home`, `components`, `docs` specs). `LATEST_NPM_VERSION` in `src/app/site/site-config.ts` must be updated only after a real publish.

# 0.19 Acceptance & pre-beta stabilization — engineering on branch, NOT accepted (2026-10-31)

Branch `feat/quartz-0.19-acceptance-beta-readiness` (from main `6e00da2`, PR #51 merge, whose main workflow `41189480447` passed every job; publish/release jobs skipped by design). Package versions are still `0.16.0`; nothing was published; the real publication path has never run; **0.17 and 0.18 are not accepted; the API is a freeze candidate, NOT frozen; no 1.0 beta exists.** Full record and blocker list: [0.19 acceptance](../releases/0.19-acceptance.md).

What exists: manual-review tooling (`pnpm review:manual`, `pnpm review:manual:check`, `consumer/manual-review/scenarios.json`), the `/autofill` consumer lab and `scripts/consumer/autofill-real-browser.mjs` (genuine Chrome autofill verified; Firefox/Safari unverified; `autofill` row now V with that scope), the Firefox "ERROR Error" root cause (NG0750 from aborted `@defer` demo chunks) fixed with `@error` fallbacks, a deterministic FormField pending-state fixture, `docs/releases/BETA_ADOPTION_KIT.md`, and the API freeze candidate record (0 breaking / 2 additive vs published 0.16.0).

**Human decisions still open:** manual screen-reader matrix (no row executed), written waiver or completion for the 0.17 gate, first guarded publication of 0.17.0 then 0.18.0, API freeze decision (including whether `AccordionItemDirective.blurredThisTask` stays public), two independent real consumers.

# 0.18 Distribution, release engineering & API freeze candidate — implemented on branch, NOT accepted (2026-10-30)

Branch `feat/quartz-0.18-release-api-freeze` (from main `bdb27f8`). Package versions are still `0.16.0`: nothing was published and **0.17.0 is not published** (npm `latest` = 0.16.0). The 0.17 implementation is merged (PR #50) and its post-merge workflow `41037315289` passed every job (Node 20.19/24/22 consumer cells included) and deployed to Cloudflare Pages, but 0.17 acceptance is still open: manual screen-reader matrix and genuine browser Autofill are PENDING and no maintainer waiver was supplied. Full record: [0.18 acceptance](../releases/0.18-acceptance.md).

What exists: `scripts/release/` (semver policy, fail-closed registry lookups, artifact pack/verify with sha256 + npm integrity + source commit, publish planning/recovery, GitHub release metadata, rehearsal suite against a fake registry — project `quartz-release`), a rewritten `deploy.yml` (`package` job builds and packs once; consumer jobs install those tarballs; `publish` downloads the same files, concurrency-guarded, provenance; `release` binds the tag to the validated commit), the extended API guard (selectors/inputs/outputs/members/defaults, field-level BREAKING/ADDITIVE report, `--baseline`), generated `docs/api/API_INVENTORY.md`, `docs/api/FREEZE_POLICY.md`, `docs/releases/RELEASE_RUNBOOK.md`, the 0.5→1.0 migration page, the recipes guide (verified against the consumer fixture), SUPPORT/SECURITY/CONTRIBUTING and issue/PR templates. `pnpm publish:lib` is disabled.

**The API is NOT frozen.** Open items needing the maintainer: 0.17 manual a11y + Autofill decision/waiver, first guarded publication of 0.17.0, freeze decision (see FREEZE_POLICY.md).

# 0.17 Consumer compatibility — implemented on branch, NOT accepted (2026-10-30)

Branch `feat/quartz-0.17-consumer-compatibility` (from main `07783ee`, 0.16.0). Package versions are deliberately still `0.16.0`: the bump to `0.17.0` (and the `^0.17.0` Core peer) happens only when the release is accepted. Full record, commands and results: [0.17 acceptance](../releases/0.17-acceptance.md).

What exists: `consumer/` (Angular app installed from packed tarballs, three fixtures with their own lockfiles: Angular 21.2.0 minimum, 21.2.25, 22.2.4), `scripts/consumer/{run,cli,bundle-size,evidence-matrix}.mjs`, Playwright suites `consumer/e2e` (ssr, hydration, forms, overlays, navigation, controls, parity) and `consumer/e2e-cli`, hardened `quartz add`, bundle budgets, CI jobs `consumer-smoke` / `consumer-matrix` / `cli-consumer`, `docs/compatibility.md`, Doqs guides (compatibility, consumer testing, CLI).

Defects found by the consumer evidence and fixed: SSR id counters leaked across requests (`QzIdGenerator`), NavigationMenu list `aria-orientation`, Accordion focus loss on removal in Chromium, Sidebar opening an overlay on first mobile render, and the intermittent "JIT compiler unavailable" docs build (parallel Vite environments sharing one Analog AOT map; `vite.config.ts` now serialises them and `docs:check` scans for un-compiled components). Angular 21.0 does not build (Toast arrow function) so the peer range is `^21.2.0 || ^22.0.0`.

Volt parity: 31 V / 1 C / 14 N. **Open gates:** `autofill` stays C (automation cannot trigger genuine browser autofill) and the manual screen-reader matrix (`docs/releases/0.17-manual-a11y.md`) is pending. Do not merge or publish as 0.17.0 until both are resolved or explicitly waived by the maintainer.

Not covered by 0.17 evidence: touch input, physical IME, Firefox/WebKit OS-clipboard paste, Node 20/24 locally (CI-only), Angular 21.1.

# 0.16 Drawer, Resizable & Floating — implementation complete (2026-10-29)

Branch `feat/quartz-0.16-drawer-resizable-floating` (from main `ab0d56b`). `DrawerService` + Dialog exit presence, Core Splitter fixes for Resizable (RTL, `lostpointercapture`, `disabled`, `resizing`, WAI-ARIA orientation, sanitized bounds), Core overlay arrow geometry with Tooltip/Popover arrows and template contexts, Menu groups/labels, CLI (`drawer`, `resizable` alias), docs/demos/playgrounds, `e2e/floating-016.spec.ts` and consumer fixture. Rows drawer/resizable/tooltip/popover/dropdown-menu → V. Evidence and release-chain status: `docs/releases/0.16-acceptance.md`. Merge/publish only after 0.13–0.15 are published from their source snapshots.

# 0.15 Feedback & Value Indicators — implementation complete, release blocked (2026-10-28)

## Current release gate

Branch `feat/quartz-0.15-feedback-indicators`, based on synchronized main `adb817496d721bcf78810e8d28b96c4deb77a3ed`, is in draft PR #46. Progress, Meter, Avatar (including deterministic SSR fallback and stale-load protection), Toast content/actions, docs, demos/playgrounds and CLI registrations are implemented. Full unit/coverage passes (666 tests; 89.51% statements, 76.61% branches, 91.89% functions, 92.11% lines); focused 0.15 primitives pass (43/43); feedback E2E passes 21/21 across Chromium, Firefox and WebKit with raw SSR fallback, axe and hydration checks; strict tarball consumer AOT and docs checks pass. Maintenance PR #47 has 648 clean full-suite passes and three WebKit cases passing after retry; its generated-docs correction is in a follow-up run. 0.13/0.14 publication and 0.15 merge/release remain blocked. See `docs/releases/0.15-acceptance.md`.

## 0.14 Text, File Input & FormField — merged, release pending (2026-10-28)

Branch `feat/quartz-0.14-text-file-form-field`, based on starting main `274745fe2626aa000bc79c3f37e9f4bccca4def6`. Initial FormField, InputOTP, Autofill and native FileUpload/Dropzone APIs, optional Forms adapters, CLI entries, docs, demo/playground, focused tests and consumer fixture are implemented. Core and Primitives library builds passed. The feature PR #45 is merged. This work has not produced a verified 0.14 package release: the manifests at the audited main commit remain 0.13.0, and only the earlier 0.12.0 npm artifacts are confirmed. Version and source-specific publication remains pending behind the 0.13 recovery.

PR #45 merged the 0.14 implementation, but workflow `40654239949` failed E2E and skipped npm/Pages; the manifests remained at 0.13.0. The 0.13 reconciliation workflow `40526751145` also failed E2E and skipped publication. A maintenance PR #47 now addresses the shared route activation cause and the three WebKit cases still requiring retries. Do not bump or publish later minors until its checks pass and the exact 0.13/0.14 source and version sequence is verified.

## 0.13 Navigation & Roving Focus — release reconciliation in progress (2026-10-27)

The 0.13 implementation was merged in PR #43. Main workflow `40494140662` passed quality, unit/coverage,
consumer and full three-engine E2E, then deployed Pages and created `v0.12.0`. The manifests were stale,
so both npm packages were published as 0.12.0 from source that already included the 0.13 implementation.
The immutable 0.12.0 artifacts are not republished. Maintenance PR #44 set Core/Primitives to 0.13.0
and the Primitives Core peer range to `^0.13.0`, but workflow `40526751145` failed E2E and skipped
publication, release and Pages. A separate maintenance branch registers the missing legacy fixture routes, uses a browser-platform readiness guard, and repairs a Pagination focus regression. Its final local full run completed 651 cases: 648 passed cleanly and three WebKit cases passed after retry; the three focused cases pass across all engines (9/9). PR #47 is open and its latest GitHub checks are pending. Verify npm 0.13.0, GitHub Release `v0.13.0` and Pages only after maintenance checks pass and publication from the exact historical source is complete.

## 0.12.0 Date & Date Range — 2026-10-25

DatePicker and DateRangePicker were merged before PR #43. The original 0.12 source workflow
`40223989422` failed E2E, so it did not publish. Workflow `40494140662` later published both 0.12.0
packages and deployed/created `v0.12.0` from `274745f`; that source included the 0.13 implementation.
The package version is immutable. See the reconciliation record in `docs/releases/0.12-acceptance.md`.

## 0.11.0 Range & toggle controls — 2026-10-24

Branch `feat/quartz-0.11-range-toggle-controls` (baseline `main` @ `820bcf8`, 0.10.0). Delivers RangeSlider
(`{ low, high }`, non-crossing, `minDistance`), the Slider numeric/gesture contract, Toggle/ToggleGroup
`valueChangeCommitted` + `allowDeselection`, and the Forms adapters `SliderControlDirective`,
`RangeSliderControlDirective`, `ToggleControlDirective`, `ToggleGroupControlDirective`. Volt rows `slider`,
`range-slider`, `toggle`, `toggle-group` → V (12/46 V). Evidence, differences from Volt and limitations:
[0.11 acceptance](../releases/0.11-acceptance.md). Packages are `0.11.0`.

Open follow-ups: verify the 0.13.0 release reconciliation; manual screen-reader review;
real SSR/hydration matrix (0.17).

## 0.10.0 Advanced selection + Doqs documentation — 2026-10-24

Branch `feat/quartz-0.10-selection-doqs` (baseline `main` @ `32c55ab`, 0.9.0). Delivers multiple Select, groups for
Select/Listbox/Combobox, the Combobox query/value/IME/async contract (`createLatestRequest`), `ComboboxControlDirective`,
and moves the official documentation to Doqs (`@doqs/analog@0.10.0`): prerendered static site in
`dist/analog/public`, Markdown under `src/content/docs`, generated API reference (`pnpm docs:api`), source-backed
page (`doq.content.json`), Pagefind search, legacy URL redirects (`public/_redirects`). Volt rows `select`, `listbox`,
`combobox` → V (8/46 V). Evidence and limitations: [0.10 acceptance](../releases/0.10-acceptance.md); Doqs findings:
[doqs-feedback](../integrations/doqs-feedback.md). Local chain: 567 unit tests, 522 Playwright executions (3 engines),
AOT consumer smoke. Packages are `0.10.0`.

Docs workflow: `pnpm docs:api` / `docs:content` regenerate; CI runs `docs:api:check`, `docs:content:check`,
`docs:doctor`, then `build:demo` + `docs:check`. Add a primitive page under `src/content/docs/primitives`, a demo in
`src/app/docs-demos` (registered in `registry.ts`) and/or a playground in `src/app/docs-playgrounds/registry.ts`;
`src/docs-integrity.spec.ts` verifies the wiring.

Open follow-ups: 0.11 range controls; Doqs issues in the feedback doc; manual screen-reader review; real
SSR/hydration matrix (0.17).

## 0.9.0 Selection, controls, Angular Forms & Volt parity contract — 2026-10-23

Branch `feat/quartz-0.9-selection-forms-parity` (baseline `main` @ `6c64097`, 0.8.0). Delivers
Listbox/Select/Checkbox/Switch/RadioGroup/Tabs/Accordion consolidation, the optional Forms entry point
`@quartz-headless/primitives/forms` (Checkbox, Switch, RadioGroup, Select, Listbox; `@angular/forms` is an
optional peer), the Select accessible-naming contract, and the **Volt UI parity inventory**
([`docs/api/volt-parity.md`](../api/volt-parity.md), Volt `7c76ef3`: 46 rows — V 5, C 2, P 12, M 13, N 14).
Product requirement now in force: Quartz 1.0 must provide the headless behaviour of every public Volt
component; roadmap = 0.10–0.16 parity families, then 0.17 consumers (Angular 21.2 **and 22**, real
SSR/hydration), 0.18 freeze (the old 0.10/0.11), then beta/RC/1.0. Evidence and decisions:
[0.9 acceptance](../releases/0.9-acceptance.md), [forms spec](specs/v1-forms.md),
[selection contract](specs/v1-selection-controls-contract.md). Local chain: 542 unit tests, 393
Playwright executions (3 engines), AOT tarball smoke with `ReactiveFormsModule`. Packages are `0.9.0`.

Open follow-ups: all non-V Volt rows (owning milestones in the inventory); Angular 22 fixture; real
SSR/hydration; manual screen-reader review; Forms entry not distributed by the CLI.

## 0.8.0 Floating & feedback consolidation — 2026-10-23

Branch `feat/quartz-0.8-floating-feedback` (baseline `main` @ `c0fe057`, 0.7.0). Delivers
08-01…08-07: Dialog contract + true modal isolation (`inert`, internal, per-Document ref-counted),
Tooltip description preservation / interaction sources, Popover and Menu lifecycle fixes, Toast
exact pause/resume + announcement semantics + CSS variables, and cross-primitive Playwright
composition (`e2e/floating.spec.ts`, fixture `/e2e-floating`) in three engines. Decisions:
[floating contract](specs/v1-floating-contract.md) §8–9; evidence, limitations and migration:
[0.8 acceptance](../releases/0.8-acceptance.md). Public exports/signatures unchanged (snapshots
identical); additive `DialogConfig.ariaLabel`. One narrow Core fix (`OverlayRef` no longer
re-destroys a view Angular is destroying). Packages are `0.8.0`; Primitives peers on
`@quartz-headless/core@^0.8.0`.

Open follow-ups: ~~Select listbox has no default accessible name~~ (fixed in 0.9); manual
screen-reader validation of Toast/Dialog pending; consumer-owned `<body>` portals during a modal
are background (no opt-in hook); real SSR/hydration matrix (now 0.17).

## 0.7.0 Core consolidation — 2026-10-22

Branch `feat/quartz-0.7-core-consolidation` (baseline `main` @ `1e14aab`, 0.6.0). Delivers
CORE-01…05 / 07-01…07-08: focus contract, layer composition
([spec](specs/v1-layer-composition.md)), overlay lifecycle/geometry, Collection recovery and
Viewport/Directionality fixes. Details, decisions, migration and limitations:
[0.7 acceptance](../releases/0.7-acceptance.md). Public exports/signatures are unchanged
(declaration snapshots in `docs/api/snapshots/`). Packages are `0.7.0`; Primitives peers on
`@quartz-headless/core@^0.7.0`. Validation results are recorded in the acceptance note and the PR.

Open follow-ups: modal background isolation and floating-surface composition (0.8); real
SSR/hydration and wider AOT matrix (0.10); conditional Core areas (Splitter, Drag & Drop,
Virtual scroll) stay conditional.

## Roadmap 1.0 planning — 2026-09-05

Documentation-only review of base commit `9a615d9` (local package manifests: `0.5.0`).
No library implementation, API, version or workflow changes were made. The proposed roadmap
is in [ROADMAP.md](../../ROADMAP.md), with an evidence-based
[readiness audit](../releases/V1_AUDIT.md) and
[per-minor execution briefs](../roadmap/README.md) for bounded model assignments.
Scope decisions are proposals, not approved API removals or completed milestones.

Baseline verification passed: typecheck, lint, format check, 358 tests across 49 files,
library builds/artifact verification, external tarball install + TypeScript smoke, and
258 E2E runs (86 cases across Chromium/Firefox/WebKit). The consumer smoke does not run
Angular AOT or hydration; coverage thresholds and full API contract gates are proposed work.
The audit below remains historical context and does not supersede the current manifest version.

## 0.6 contracts release prep — 2026-09-06

Phase 0.6 is prepared for release on branch `v1-roadmap`. New contract artifacts:
`docs/api/public-surface.md`, `docs/api/v1-scope.md`,
`docs/ai/specs/v1-core-contract.md`, `docs/ai/specs/v1-floating-contract.md`,
`docs/ai/specs/v1-selection-controls-contract.md`, `docs/ai/specs/v1-forms.md`,
`docs/releases/0.5-migration.md`, archived `docs/releases/0.6-contracts.md` and
`docs/releases/0.6-acceptance.md`.

Coverage config now lives in root `vitest.config.ts` with package-aware baseline thresholds.
The old per-package `coverage.all` entries were removed because Vitest 4 no longer uses that
option. No library runtime behavior or public exports changed in this pass. Package versions are
prepared as `0.6.0`, and `@quartz-headless/primitives` peers on `@quartz-headless/core@^0.6.0`.
The existing CI workflow publishes npm and creates the GitHub Release after a merge to `main` if
those package versions are not already present on npm.

Release-prep verification passed locally: `pnpm build:lib`, `pnpm verify:build`,
`pnpm verify:consumer` with a temporary npm cache, `pnpm lint`, `pnpm format:check`,
`pnpm typecheck`, `pnpm test:coverage` and `pnpm e2e` outside the sandbox for localhost binding.

> **Last updated: 2026-09-02** (Stability Audit — Core + all 0.4.0 Primitives)
>
> ⚠️ **Agents: update this file at the end of any session that changes what's true here**
> (new primitive, status change, publish, new known issue). Update the date and commit ref.

## Stability Audit — Core + all Primitives (2026-09-02)

Full audit of `@quartz-headless/core@0.4.0` + `@quartz-headless/primitives@0.4.0` against the
architectural rules in `ARCHITECTURE.md`/`BEST_PRACTICES.md` — consolidation, not horizontal
growth. No new primitives, no new Core foundations. Full findings matrix (P0–P3, evidence,
resolutions) in `docs/ai/STABILITY_AUDIT.md`. All confirmed P0/P1 findings were fixed and
verified (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:coverage
&& pnpm build:lib && pnpm verify:build && pnpm verify:consumer && pnpm build:demo && pnpm e2e`
all green). Some fixes are **deliberate, pre-1.0 breaking changes** — see the tally below.

- **Focus**: `getFocusableElements()` now excludes elements with an explicit `tabindex="-1"`
  on every selector branch (previously only the generic `[tabindex]` branch did); the trap's
  forward-Tab branch now reclaims focus when it's already outside the container (previously
  only Shift+Tab did); `isFocusable()` now treats an `aria-hidden="true"` ancestor the same
  as `hidden`/`inert`; the zero-focusable fallback now makes the container script-focusable
  itself before falling back to it, instead of requiring every consumer to replicate
  Dialog's manual `tabindex="-1"` workaround.
- **Dismiss**: the open-layer stack is now keyed per `Document`
  (`WeakMap<Document, ...>`, mirroring `scroll-lock`) instead of module-global, so Escape
  /outside-pointer routing in one Document can't be starved by a layer registered in an
  unrelated one (iframe, second Angular app root). Outside-pointer dismissal now registers a
  single `pointerdown` listener instead of `pointerdown`+`mousedown`+`click` together, which
  could fire the dismiss callback more than once per physical interaction.
- **Collection**: `activeId()` is now derived from `activeItem()` (a computed), not a
  separately-tracked signal — previously, if the active item's `disabled` flipped `true` in
  place (no explicit navigation call), `activeId()` kept returning the stale id while
  `activeItem()` correctly went `null`, and `activeTabIndex()` kept pinning `tabindex=0` on
  the now-disabled item. This affected every Collection-based primitive (Tabs, Accordion,
  Stepper, ToggleGroup, RadioGroup, Select, Menu, Listbox, Combobox).
- **Overlay**: `OverlayRef.open()` now re-appends the shared portal container to `document
.body` on every open, guaranteeing correct DOM stacking order against Dialog's own backdrop
  /wrapper (same z-index) regardless of which opened first — previously a Menu/Select/Popover
  opened _inside_ an already-open Dialog could render behind it. `getScrollParents` is now
  exported from Core (used internally and by Tooltip, see below).
- **Viewport**: documented the `0×0` SSR default and the mitigation (seed a known default via
  the already-public `setSize()` before first render) directly on `ViewportService`; added
  `viewport.service.ssr.spec.ts`. No new API.
- **DragDrop** (Core): removed the `cursor`/drag-image `opacity`/`rotate` visual opinions and
  the deprecated `aria-grabbed` attribute (native HTML5 DnD isn't keyboard-operable — this
  wrapper's scope is now documented as such, not falsely implied via ARIA); added an optional
  `orientation` input to `DropZoneConfig` (the `width>height` heuristic remains the default
  when unset); added `data-qz-dragging`/`data-qz-disabled`/`data-qz-drag-over`/`data-qz-can-drop`
  alongside the existing legacy classes (kept, not removed).
- **Splitter**: migrated from separate mouse/touch listeners to unified Pointer Events
  (mirroring Slider's existing pattern), fixing a real multi-instance/multi-touch coordinate
  bug and a destroy-mid-drag leak where the container-scoped service's `isDragging` could get
  stuck `true` forever. Keyboard behavior (including the deliberately physical, unmirrored
  Left/Right model) is unchanged.
- **Toast**: `aria-live` politeness no longer depends on container position — each toast now
  sets its own `role` (`alert` for `type: 'error'`, `status` otherwise), and the container's
  `aria-live` is a fixed `"off"`. The countdown interval now starts/stops based on whether any
  toast actually has active countdown work (`duration > 0 && !isPaused`), not array emptiness
  — a persistent (`duration: 0`) toast no longer keeps a 100ms interval running forever, and
  ticks that change nothing no longer force a signal write. Added `data-qz-type` alongside
  the existing `qz-toast--{type}` class.
- **Tooltip**: removed `tooltipInteractive`/`TooltipConfig.interactive` — it kept
  `role="tooltip"` while making content genuinely focusable/hoverable, a real WAI-ARIA
  violation; migrate to Popover for interactive content (demo page updated with the
  migration). De-duplicated scroll-dismiss: Tooltip's own single dismiss controller now
  handles scroll (`closeOnScroll: false` passed to Overlay instead of doubling up).
- **Tree** (the biggest change this round): `TreeNodeComponent`'s host — not a
  template-internal wrapper — now owns `role="treeitem"`, roving `tabindex`, every `aria-*`
  attribute, and click/keydown/focus handling, for _both_ the default markup and a custom
  `nodeTemplate`. Previously, supplying a custom template silently dropped all of the above,
  including real DOM focus (the roving-focus effect targeted a `viewChild` that only existed
  in the default-template branch). **Breaking**: existing custom templates must remove
  `role`/`tabindex`/`aria-*`/row-level click/keydown handlers from their own template root
  (Quartz's host now owns them) — demo (`tree.page.html`, `tree.snippets.ts`) updated to the
  new contract. `role="tree"` moved from an inner `<div>` to the component host, so
  `aria-label`/`aria-labelledby` passthrough on `<qz-tree>` now actually works (was silently
  inert before). Stripped the full visual stylesheet (colors, hover/selected backgrounds,
  border-radius, transitions, font-size) from `TreeNodeComponent`, keeping only structural
  layout + indentation. Also found and fixed, during e2e verification of the above (not in
  the original audit pass): the roving-focus side effect used a plain `effect()`, which can
  run before a render cycle's DOM update is committed, letting a real browser silently drop
  the `.focus()` call — reproduced directly in Chromium (Home/End focus landing late or not
  at all in ~2 of 5 runs). Fixed by switching to `afterRenderEffect()` (the pattern already
  used elsewhere, e.g. `navbar.directive.ts`), verified stable across repeated real-browser
  e2e runs.
- **Navbar**: `stuck` is now `computed(() => sticky() && scrolled())` instead of a
  separately-thresholded signal — previously `stuck` could be `true` while `scrolled` was
  `false` (different, inconsistent thresholds), a real contradictory-attribute-pair bug. Real
  CSS-pinned-state detection (IntersectionObserver sentinel) would need new DOM authoring
  this directive doesn't do and has no prior art for — documented as deferred, not built.
- **Dialog**: added `viewRef.onDestroy(() => ref.close())` — if the host `ViewContainerRef`
  is destroyed while the dialog is open (e.g. a route navigation away from its host),
  Angular previously tore down the view directly, bypassing `DialogRef#close()` and leaking
  the backdrop/wrapper, the scroll lock, and the document keydown listener permanently.
- **Popover / Combobox**: `ngOnDestroy` now routes through the existing guarded
  `close()`/`closePopup()` instead of calling the internal `finishClose()` directly — a
  trigger/combobox destroyed while never opened (or already closed) no longer emits a
  spurious `closed` event for a transition that never happened. Confirmed as the identical
  bug independently in both primitives.
- **Controls — breaking cleanup**: `[qzCheckbox]`, `[qzSwitch]`, `[qzToggle]`,
  `[qzToggleItem]` selectors tightened to `button[qzX]` (they already relied on native
  button tabindex/disabled/Enter-Space-activation and had zero real non-button usage in this
  repo — Toggle didn't even bind its own keydown handler, so a non-button host had no
  keyboard support at all). `RadioGroup`/`RadioDirective` deliberately kept generic
  (`[qzRadio]`, no tag restriction) — it already drives selection itself (Space handling,
  `role="radio"`, click delegation) rather than relying on native button semantics; this is
  now covered by a regression test rendering `<span qzRadio>`. Switch's `toggled` output
  renamed to `checkedChangeCommitted`, matching the `<model>ChangeCommitted` convention
  already used by Checkbox/Toggle. All three commit outputs confirmed to carry genuinely
  distinct information from their models (they don't fire on a programmatic model write,
  only on real user interaction) — kept, not removed.
- **ID generation / SSR**: audited, found **no confirmed defect** — no `Math.random()`/
  `Date.now()` anywhere, every id+its paired `aria-*` reference is generated together off
  the same counter read (can't diverge within one render), and this demo app runs SPA-only
  (`ssr: false`) so there's no live SSR exposure today regardless. 26 files hand-roll an
  identical id-counter pattern — real duplication, but deferred (P2, DX-only; no suitable
  official Angular primitive exists to replace it with, and it doesn't warrant a Core
  `IdManagerService`).
- **Real package consumer smoke test**: `scripts/verify-build.js` only ever inspected the
  built `dist/` folders directly — it could never catch a broken `exports` map, an
  unsatisfiable peerDependency range, or a file ng-packagr silently failed to ship. Added
  `pnpm verify:consumer` (`scripts/consumer-smoke.js` + `scripts/consumer-smoke/fixture/`):
  packs both built packages into real npm tarballs, installs them into a throwaway fixture
  outside the pnpm workspace, and `tsc --noEmit`s a file that imports only the bare
  `@quartz-headless/core`/`@quartz-headless/primitives` specifiers (`CollectionStore`,
  `DialogService`, `CheckboxDirective`, `SliderDirective`, `ToastContainerComponent`). Wired
  into CI right after `verify:build`; not part of pre-commit (real network install).
- **Deferred** (documented in `STABILITY_AUDIT.md`, not built this round — see that file for
  the full P2/P3 list): Collection's unregister/move recovery target (first-enabled, not
  nearest-neighbor); Sidebar's `desktopOpen` seeding edge case when starting mobile with
  `[open]="false"`; Overlay reposition-on-resize; `OverlayTriggerDirective` never firing
  `closed` on destroy; Navbar/Sidebar not resetting their `open` model on destroy-while-open;
  the 26-file id-counter DX dedup; Toast's `gap`/`padding` as hardcoded pixels; a real
  keyboard-operable drag-and-drop model (separate design project, explicitly out of scope).

**Versioning**: this round mixes compatible bug fixes with **deliberate pre-1.0 breaking
changes** — Tree's custom-template contract, Tooltip's `tooltipInteractive` removal,
Controls' `button[...]` selector tightening, and Switch's `toggled` rename. None of these
affect this repo's own demo/tests (verified per-area in `STABILITY_AUDIT.md`), but they are
real breaks for any external 0.4.0 consumer — a minor bump, not a patch, per semver's
pre-1.0 convention (breaking changes bump minor). Both packages were bumped to **`0.5.0`**
(see "Version & publish status" below) in a follow-up commit on the same branch; not
published yet.

## Directionality Core foundation (2026-08-28)

Added `packages/core/src/directionality/` — `DirectionalityService` (signal-based, resolves
`document.documentElement`'s effective `dir` once at construction) plus pure helpers
(`resolveDirection`, `inlineToPhysical`/`physicalToInline`, `inlineStartKey`/`inlineEndKey`/
`resolveInlineArrowKey`). Full audit, API, and decisions are in
`docs/ai/specs/directionality.md`. Key points for future sessions:

- `CollectionConfig` gained `direction: Direction` (default `'ltr'`) — `handleKeydown`'s
  horizontal-axis Arrow mapping is now direction-aware; default behavior is byte-for-byte
  unchanged. Vertical Up/Down are never affected.
- `OverlayPlacement`'s `top-start`/`top-end`/`bottom-start`/`bottom-end` now resolve against
  the anchor's own `dir` (via `resolveDirection` in `OverlayRef`); `left`/`right` placements
  stay purely physical. `calculatePosition()` gained a trailing optional `direction` param.
- **Deliberately unchanged**: Splitter's ArrowLeft/Right stay physical (position is measured
  from the container's physical left edge; mirroring only the keyboard would desync it from
  pointer dragging). Listbox and Tree keep their own physical key handling — neither calls
  `CollectionStore.handleKeydown` today, so fixing Collection didn't reach them; revisit when
  a Menu/Tabs primitive needs the same mirroring.
- No `MutationObserver`: direction is resolved once, with `refresh()`/`set()` as explicit,
  cheap escape hatches for apps that toggle direction dynamically.
- New demo page at `/directionality` (Core, sidebar + `extraRoutes` entry like tree/viewport/
  tooltip/listbox).

## Quartz 0.1.0 foundation release prep (2026-08-30)

Quartz is now prepared for the first real minor release:
`@quartz-headless/core@0.1.0` and `@quartz-headless/primitives@0.1.0`.

- Core hardening: `CollectionStore` repeated-character typeahead now cycles matching items
  instead of searching the repeated string literally; focus helpers avoid restoring focus
  to removed, disabled, hidden or otherwise unfocusable targets.
- New Primitive: `Menu` (`qzMenuTrigger`, `qzMenu`, `qzMenuItem`, `qzMenuSeparator`,
  `qzMenuCheckboxItem`, `qzMenuRadioGroup`, `qzMenuRadioItem`) built from Collection,
  Overlay, Dismiss, Focus and Directionality. Supports roving tabindex, typeahead, disabled
  items, nested submenus, RTL inline-start/end keyboard behavior, outside/tree dismissal,
  checkbox items and radio groups.
- New Primitive: `Popover` (`qzPopoverTrigger`, `qzPopover`) built on Overlay. It is
  non-modal by default, supports controlled/uncontrolled `open`, placement/offset/flip,
  outside/Escape dismissal, ARIA trigger relationships, and optional initial focus for
  interactive content.
- CLI registry now includes `menu` and `popover` as Primitives with
  `peerDeps: ['@quartz-headless/core']`; `verify-build` now checks their built public API
  exports.
- Demo/docs now include `/menu` and `/popover`, sidebar entries, route-cache `extraRoutes`,
  updated README install/package language, and removal of stale unscoped package examples
  from user-facing docs.

## Split into @quartz-headless/core + @quartz-headless/primitives (2026-08-27)

The single-package Core/Primitives split from 2026-08-26 (see git history) has been
superseded: Quartz now ships as **two separate, independently-versioned npm packages**
under the `@quartz-headless` npm org — `@quartz-headless/core`
(`packages/core/`) and `@quartz-headless/primitives` (`packages/primitives/`, depends on
core via a real `peerDependency`). `packages/quartz/` no longer exists. Full details —
dependency graph, why cross-package resolution must go through `node_modules` and not a
source-pointing tsconfig path, why the Vitest source-alias shortcut doesn't work — live in
`ARCHITECTURE.md`. Read that before touching either package's build/test config; the
constraints there aren't obvious and are easy to accidentally undo.

- **The old unscoped `quartz-headless` package is frozen** at its last published version
  (v0.2.1) per an explicit decision — CI no longer builds or publishes it. Don't resurrect
  `packages/quartz/` or its publish job.
- This repo is now a **real pnpm workspace** (`pnpm-workspace.yaml: packages/*`) for the
  first time — it wasn't one before, despite the `packages/` folder naming.
- Root `package.json`: added `"private": true` (wasn't actually set before, despite
  CLAUDE.md claiming it was — the code/config always wins over stale docs).
- `pnpm typecheck` and `pnpm build:lib` both build `@quartz-headless/core` first, then
  build/typecheck primitives against it — this ordering is required, not incidental.
  Running `ng build quartz-primitives` (or its Vitest project) standalone without core
  built first will fail to resolve `@quartz-headless/core` — that's expected.
- CLI (`cli/registry.js`, `cli/commands/add.js`) redesigned again: Core stays flat
  copy-source with zero deps; Primitives entries switched from `deps` (copied Core
  siblings) to `peerDeps: ['@quartz-headless/core']` — `quartz add dialog` now tells the
  consumer to `npm install @quartz-headless/core` instead of copying `focus`/`dismiss`
  source. Output is flat again (`<output>/<name>/`), no more layer-nested folders.
- Demo app (`src/`) now imports from `@quartz-headless/core` /
  `@quartz-headless/primitives` (aliased to each package's source for fast local dev — see
  `ARCHITECTURE.md` "Path aliases"). Sidebar shows two groups ("Core"/"Primitives");
  per-page badges say "Core" or "Primitive" matching the real classification (previously
  ad-hoc category words like "Layout"/"Interaction"/"Selection").
- CI (`.github/workflows/deploy.yml`) publish job now publishes core then primitives
  independently, each with its own "already published?" version check.

## Review-plan remediation status (see `REVIEW_PLAN.md`)

All P0 items are done. Previous session completed **P1.1–P1.4**, **P2.1–P2.2**, **P2.4–P2.6**
and **P3.1–P3.2**. This hardening round additionally completed:

- **P1.5** `TreeService` coverage substantially improved (→ 44 new tests, now near 95%+).
- **P2.4** end-to-end CLI smoke test added (`cli/cli.smoke.spec.js`) and wired into
  `pnpm test` via a new Vitest workspace project.
- **P3.3** route-cache workaround: new `(docs)/tooltip.page.ts` required a manual `extraRoutes`
  entry in `src/app/app.config.ts`, confirming the workaround is still needed.
- Added **package build smoke test** (`scripts/verify-build.js`) verifying `dist/quartz/`
  contents and public API exports.
- Added **tooltip docs/demo page** (`/tooltip`) with sidebar entry and snippets.
- Expanded **E2E behavior coverage** for dialog (Escape/backdrop/focus trap), tooltip
  (hover/focus/placement), tree (keyboard nav/selection), and splitter (keyboard resize).
- CI aligned with `packageManager` (`pnpm@10.30.1`) and now runs `build:lib` +
  `verify:build` before unit tests.
- Library version bumped to **v0.0.5** (v0.0.4 was already published to npm) and CI now
  includes an npm publish job after `unit-tests` + `e2e-tests` pass on `main`.

**P3.4 is now done**: the `ReplaySubject` (DialogRef, one-shot) vs `Subject` (OverlayRef,
reusable) split is deliberate, documented in both files and covered by tests. No review-plan
items remain open.

## Version & publish status

- `quartz-headless` (legacy, unscoped) is **frozen** at its last published version
  (v0.2.1) — no longer built or published from CI.
- `@quartz-headless/core` and `@quartz-headless/primitives` are prepared as **v0.6.0** in their
  `package.json` (bumped from 0.4.0 — the 2026-09-02 stability audit round included
  deliberate breaking changes: Tree's custom-template contract, Tooltip's
  `tooltipInteractive` removal, the `button[qzX]` selector tightenings, and Switch's
  `toggled` rename — see the Stability Audit entry above and `docs/ai/STABILITY_AUDIT.md`).
  Primitives' peer range on Core is `^0.6.0`. CI's `publish` job
  (`.github/workflows/deploy.yml`) auto-publishes on `main` whenever a package's
  `package.json` version isn't already live on npm.
- Root monorepo package stays `"private": true`; npm publication happens per-package from
  CI on push to `main` (see "Publish" row in ARCHITECTURE.md's build/test topology table).
- Docs site live at <https://quartz-headless.andersseen.dev> (Cloudflare Pages).
- Pre-1.0: breaking API changes are acceptable but should be deliberate and documented in
  the README/demo pages.

## Combobox primitive implemented (2026-08-31)

`docs/ai/specs/combobox.md` captures the post-0.1.0 Combobox architecture decision, and
`packages/primitives/src/combobox/` now implements the first editable Combobox primitive.

Key decision: Combobox should reuse Core `CollectionStore`, `Overlay`, `Dismiss`, `Focus`
and `Directionality`, and it should reuse Listbox behaviour conceptually, but it should not
directly compose the current `ListboxDirective`/`ListboxOptionDirective` as-is. The current
Listbox container owns focus/key handling and `aria-activedescendant`; editable Combobox
must keep DOM focus on the input and put the active descendant relationship there. If build
work reveals real duplication, prefer a small primitives-private shared option controller
over a new Core abstraction.

Implemented API: `qzCombobox`, `qzComboboxInput`, `qzComboboxContent`,
`qzComboboxListbox`, `qzComboboxOption` and optional `qzComboboxTrigger`. The primitive has
controlled `value`, `inputValue` and `open` models, input-owned ARIA, Overlay-backed popup
rendering, default/custom/no filtering, disabled options, object values with `displayWith`
and `compareWith`, outside/focus/scroll dismissal and IME-safe keyboard handling.

## Quartz 0.2.0 navigation, selection and controls (2026-08-31)

`docs/ai/specs/0.2.0-navigation-selection-controls.md` captures the release audit and
implementation decisions. The scoped packages are prepared as
`@quartz-headless/core@0.2.0` and `@quartz-headless/primitives@0.2.0`.

- Core added `scroll-lock` with `createScrollLock(document)`. It coordinates nested and
  independent consumers per `Document`, preserves the original body overflow style, exposes
  `lock()`, `unlock()`, `destroy()` and is a no-op under SSR. Dialog now uses this Core
  utility instead of keeping a private body overflow counter.
- Primitives added Select, Tabs, Accordion and Switch. Select composes Overlay, Dismiss,
  Focus, Collection and Directionality; Tabs uses Collection + Directionality for roving
  focus and RTL horizontal keys; Accordion uses Collection for header navigation only;
  Switch stays intentionally standalone.
- Listbox, Combobox and Select were reviewed together. No shared public selection
  abstraction was added because the three widgets have different focus ownership models.
  Keep using Core `CollectionStore` directly unless a fourth primitive proves a smaller
  primitives-private extraction is worth it.
- Docs, sidebar, route-cache `extraRoutes`, CLI registry, CLI smoke coverage and package
  build verification now include `scroll-lock`, `select`, `tabs`, `accordion` and `switch`.
  `@quartz-headless/primitives` peers on `@quartz-headless/core@^0.2.0`.
  Presence/exit animations remain explicitly out of scope for this minor.

## Quartz 0.3.0 Controls & Interaction (2026-09-01)

This release adds Checkbox, RadioGroup, Toggle, ToggleGroup and Slider as primitives, while
leaving Core without a new control/form/range foundation. The controls consume the existing
Core pieces where useful: RadioGroup and ToggleGroup use `CollectionStore` plus
Directionality for roving focus, disabled skipping, DOM-order navigation and RTL horizontal
keys; Slider uses Directionality for consistent horizontal RTL pointer and keyboard mapping.

Dialog received a headless cleanup: its backdrop no longer gets a default visual
`background`, retaining only structural styles required for positioning and backdrop
interaction. `docs/architecture/foundations.md` now records the structural CSS policy:
behavioral layout/geometry is allowed, visual color/shadow/border/typography/animation is
consumer-owned. Slider's `--qz-slider-percent` is explicitly a geometry hook, not a visual
token.

Forms decision for 0.3.0: no CVA or Signal Forms adapter yet. The control APIs stay based on
`model()`/`input()` so consumers can integrate them from the outside; a reusable forms
adapter can be revisited if future controls reveal meaningful duplication.

Checkbox decision for 0.3.0: `qzCheckbox` is button-first only. Native
`<input type="checkbox">` support was not added because browser input state, `indeterminate`
DOM properties and the button ARIA pattern would create two subtly different surfaces. Revisit
only if real consumers need native form submission semantics.

## Quartz 0.4.0 Navigation & Layout (2026-09-01)

This release adds Sidebar, Navbar and Stepper as primitives and leaves Core without a new
navigation/layout foundation. The audit found the existing foundations sufficient:
Viewport covers breakpoint state, Dismiss covers layered Escape/outside pointer dismissal,
ScrollLock covers document body locking, Focus covers optional initial focus/trapping, Directionality
covers logical inline sides/RTL and Collection covers Stepper roving focus.

- **Sidebar** (`qzSidebar`, `qzSidebarPanel`, `qzSidebarContent`, `qzSidebarTrigger`) models app
  navigation sidebar behavior: `open` vs `collapsed`, `push` vs `overlay`, desktop/mobile mode
  selection via Viewport breakpoints, logical `inline-start`/`inline-end` sides, structural size
  hooks (`--qz-sidebar-size`, `--qz-sidebar-collapsed-size`) and overlay dismissal.
- **Navbar** (`qzNavbar`, `qzNavbarTrigger`, `qzNavbarMenu`) owns sticky/static behavior,
  thresholded `scrolled`/`stuck`, scroll direction, reveal state and a dismissible responsive menu.
  It intentionally exposes state only; blur, background, borders and animation stay in the consumer.
- **Stepper** (`qzStepper`, `qzStep`, `qzStepTrigger`, `qzStepPanel`, `qzStepperNext`,
  `qzStepperPrevious`) uses value-based controlled state, supports linear/non-linear navigation,
  consumer-supplied completion, disabled steps, horizontal/vertical orientation, RTL-aware keyboard
  navigation and active-step recovery when dynamic steps are removed.
- No shared public `NavItem` was extracted. Sidebar/Navbar docs need links, but the reusable
  behavior is currently only active/ARIA reflection and would be premature as a public primitive.
  Quartz remains router-agnostic and imports no Angular Router from the package implementation.

## Primitive status matrix

| Primitive             | Lib code | Unit tests | Demo page | CLI registry                        | Notes                                                                                                        |
| --------------------- | -------- | ---------- | --------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| overlay (Core)        | ✅       | ✅         | ✅        | ✅ deps:[dismiss]                   | Foundation for dialog + tooltip                                                                              |
| dialog                | ✅       | ✅ (+SSR)  | ✅        | ✅ peerDeps:[@quartz-headless/core] | Includes drawer positioning                                                                                  |
| splitter (Core)       | ✅       | ✅         | ✅        | ✅                                  | Container-scoped service pattern                                                                             |
| toast                 | ✅       | ✅         | ✅        | ✅                                  | Types now in `toast.types.ts` (naming deviation resolved)                                                    |
| drag-drop (Core)      | ✅       | ✅         | ✅        | ✅                                  |                                                                                                              |
| tooltip               | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Docs page now live at `/tooltip`                                                                             |
| tree                  | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | WAI-ARIA keyboard nav + roving tabindex (default template). Lazy per-level `loadChildren`. Manual extraRoute |
| listbox               | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Single/multi selection, active-descendant, typeahead and disabled options                                    |
| menu                  | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Dropdown menu with submenus, checkboxes, radio groups, typeahead and RTL inline keys                         |
| popover               | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Non-modal interactive floating surface with controlled state and optional autofocus                          |
| combobox              | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Editable input + listbox suggestions with active-descendant focus, filtering and Overlay positioning         |
| select                | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Single selection popup listbox with roving focus, object values, typeahead, dismissal and Overlay placement  |
| tabs                  | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Roving-focus tabs with automatic/manual activation, orientation and RTL horizontal navigation                |
| accordion             | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Single, collapsible and multiple disclosure sections with trigger/panel ARIA                                 |
| sidebar               | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Push/overlay app sidebar with open/collapsed, responsive mode, logical sides and dismissal                   |
| navbar                | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Sticky/scrolled/stuck/reveal state and dismissible responsive menu                                           |
| stepper               | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Value-based sequential flow with linear completion contract, keyboard and dynamic step recovery              |
| switch                | ✅       | ✅         | ✅        | ✅                                  | Button-first ARIA switch with controlled checked state                                                       |
| checkbox              | ✅       | ✅         | ✅        | ✅                                  | Button-first ARIA checkbox with checked/unchecked/indeterminate state                                        |
| radio-group           | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Standalone radio group using Collection + Directionality                                                     |
| toggle                | ✅       | ✅         | ✅        | ✅                                  | Button-first pressed/unpressed toggle with aria-pressed                                                      |
| toggle-group          | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Single/multiple toggle group with roving focus                                                               |
| slider                | ✅       | ✅         | ✅        | ✅ peerDeps:[@quartz-headless/core] | Single-thumb ARIA slider with keyboard, pointer and RTL support                                              |
| virtual-scroll        | ✅       | ✅         | ✅        | ✅                                  | Has ResizeObserver support                                                                                   |
| viewport              | ✅       | ✅         | ✅        | ✅                                  |                                                                                                              |
| directionality (Core) | ✅       | ✅ (+SSR)  | ✅        | ✅                                  | No `MutationObserver`; `refresh()`/`set()` for dynamic dir. See `docs/ai/specs/directionality.md`            |
| scroll-lock (Core)    | ✅       | ✅         | ✅        | ✅                                  | Per-Document scroll coordination; Dialog consumes it                                                         |

## Tree lazy loading (2026-08-18)

`qz-tree` gained an optional `loadChildren` input (`docs/ai/specs/tree-lazy-loading.md`).
Nothing about the existing API changed — without the input the behaviour is byte-for-byte
what it was. Worth knowing:

- `TreeNode.hasChildren?: boolean` lets a node declare children before they are known;
  when absent, expandability is still inferred from `children`.
- Load state lives in `TreeService` (`loadState` / `isLoading` / `loadError` / `retry`) and
  reaches consumer templates as **signals** on `TreeNodeContext`
  (`loadState`, `loading`, `error`, `retry`).
- A failed load leaves the node in `error` **and collapsed**; expanding it again (or
  `retry()`) re-issues the request. A successful load never repeats.
- **`expandAll()` never triggers loads** — it only expands already-loaded levels. Same for
  `config.expandAll`. A node with `expanded: true` in the data _does_ load, because that is
  a per-node request.
- Gotcha discovered here: `TreeService.init()` now reads service-internal signals, so the
  `TreeComponent` effects wrap their service calls in `untracked()`. Without it the init
  effect subscribes to `expandedIds` and re-initializes (wiping expansion + loaded
  children) on every expand. Keep imperative service calls out of effect tracking.

## Library review fixes (2026-08-18, v0.0.6)

A review pass over every primitive; details in `CHANGELOG.md` under 0.0.6. The ones that
change behaviour or that are easy to regress:

- **`TreeConfig.toggleOnClick` was dead config** — declared, defaulted to `true`, read
  nowhere. Now implemented: clicking a parent row expands/collapses it _and_ selects it.
  This changed one E2E test that had (accidentally) relied on click-not-expanding.
- **Toast containers swallowed clicks.** The six aria-live regions are always rendered so
  announcements work; they are now `pointer-events: none` with the toasts themselves
  `auto`. jsdom does not apply `pointer-events` from a component stylesheet, so this is
  guarded by an E2E test (`elementFromPoint` at each page corner) — verified to fail
  against the old CSS.
- **Tooltip had no Escape dismissal** (WAI-ARIA APG requires it). Added for both the text
  and template paths, wired to the same document listener lifecycle as the scroll close.
- **Dialog focus/ARIA**: the panel is `tabindex="-1"` and takes focus when it holds nothing
  focusable; generated `aria-labelledby`/`aria-describedby` ids are only applied when an
  element actually uses them (explicitly configured ids are always applied).
- `<qz-tree>` now also accepts a **content-projected `<ng-template>`**. Note this activated
  the docs page's custom-template example, which had been silently dead and read
  `toggle`/`select` off the node instead of the context — fixed in the same pass.

## In progress / next up

- **Next composition primitive**: TBD after 0.4.0 ships and real navigation/layout usage
  reveals the next missing pattern.

## Known issues / gotchas (live)

- **AnalogJS route cache**: new `(docs)/*.page.ts` files still need a manual entry in
  `extraRoutes` (`src/app/app.config.ts`). Currently listed there: tree, virtual-scroll,
  viewport, tooltip, listbox, directionality, combobox, scroll-lock, select, tabs,
  accordion, switch, checkbox, radio-group, toggle, toggle-group and slider. Do not remove entries without
  re-verifying the route in a fresh `.angular`/Vite cache.
- CLAUDE.md may lag reality on small details. When CLAUDE.md and the code disagree,
  **the code wins**; then fix CLAUDE.md.
- `package.json` has a machine-specific script `update-editor` pointing at a local Vertex
  path — ignore it, don't "fix" it, it's the author's local tooling.

## Recent history (context for "why is it like this")

- Tree lazy loading (2026-08-18) — `loadChildren` per-level fetching, `hasChildren` flag,
  signal-based load state on `TreeNodeContext`, demo section on `/tree`.
- Hardening round (2026-08-04) — tooltip docs, TreeService coverage, CLI/package smoke tests,
  E2E behavior coverage, CI alignment.
- PR #15 `feature/lib-updates` — dialog + tooltip implementation, signal return types,
  ResizeObserver in virtual scroll, tooltip types.
- PR #12 `feature/tailiwnd` — Tailwind 4 in the demo app.
- PR #11 `feature/add-volt-ui` — demo app chrome migrated to `@voltui/components`.
