# Changelog

## 0.36 engineering milestone

- Added virtualized Select and Combobox contracts for fixed-height logical options.
- Added position-owned FIFO and retain-newest policies for Toast.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### 0.22.0

Published 2026-12-31 with both manual accessibility gates waived by the maintainer (not executed). Baseline: published 0.21.0. No symbol is added or removed. Record: [docs/releases/0.22.0-acceptance.md](docs/releases/0.22.0-acceptance.md).

### Fixed

- Removing the focused element no longer sends focus to `body`. Dialog, Drawer and Popover move it to the first element of the panel, or to the panel. Menu moves it to the nearest item, and Tree to the nearest node, so the arrow keys keep working. Focus that the application moves itself is respected.
- Closing a Dialog, Popover or Menu whose opener was removed returns focus to the layer below, when there is one.
- Escape after editing the text of a selected Combobox option restores the option, its text and its value (strict mode).
- The default Combobox filter ignores accents: "mala" finds "Málaga".
- `quartz add dialog` and `quartz add tree` also copy the internal `interaction` folder.

### Website (no package change)

- Documentation pages no longer go blank and rebuild while they load (`@doqs/analog` 0.17.0).
- The documentation menu scrolls on phones, so its last entries can be reached (`@doqs/analog` 0.18.0).
- Every page declares its canonical address, documentation included, and the sitemap lists the final URLs with their trailing slash instead of 468 redirects.
- Files under `/assets` are cached for a year; HTML is still revalidated on every visit.
- Shared links show an image, and the `/e2e-*` test pages are marked `noindex`.
- No page scrolls sideways on a 360 px phone: 194 pages did, because of the source links of the API reference. Wide tables scroll on their own.
- The search shortcut is hidden on touch screens, and the version notice appears only while the documentation is ahead of npm.
- Every component page shows the code of its examples: the files that run, highlighted and with a copy button. 37 of 46 pages had none.
- The documentation index is a short selection instead of 420 cards, and the API reference has its own index at `/docs/reference/api`.
- The documentation menu lists components alphabetically, code blocks are coloured, and example buttons use the colours of the site.
- Documentation no longer mentions internal release steps or how Quartz differs from Volt UI.
- The home page has five sections instead of nine, with the install command on the first screen.
- New guide comparing Quartz with Angular Aria, Angular CDK and ng-primitives, including when not to choose Quartz.
- Searching "install" finds the Installation page first.

### 0.21.0

Published 2026-12-24 with both manual accessibility gates waived by the maintainer. Baseline: published 0.20.0. The four sections below are its contents. Migration: [upgrading to 0.21](src/content/docs/migration/upgrading-to-0-21.md). Record: [docs/releases/0.21.0-acceptance.md](docs/releases/0.21.0-acceptance.md).

### Fixed after 0.20.0

- Dialog, Drawer and every overlay (`qzOverlayTrigger`, Popover, Menu, Select, Combobox, Tooltip): template root content that changes while open now stays inside the panel. Only elements were moved, so the anchors of a root `@if`, `@for` or `@switch` stayed at the origin and the next branch rendered outside. Loose text and SVG at the root move too, in template order.
- Overlay: root elements that appear after opening receive pointer events, are measured and tracked, and inherit the id of the surface they replace so `aria-controls` keeps resolving. `mounted$` emits when the first surface appears, also when that happens after opening.

### Published types keep `null` (breaking for types only)

- The published `.d.ts` files dropped `| null` and `| undefined` from 119 public members, because the library builds ran without `strict`. They now match the source, for example `DatePickerDirective.date` is `ModelSignal<Date | null>` instead of `ModelSignal<Date>`. Runtime behaviour is unchanged.
- `SelectDirective` and `ComboboxDirective`: `activeOption` and `activeId` are declared with the `null` they already returned.
- `verify:build` fails when a `null` or `undefined` of the source is missing from the published types, and when a bundle is not partially compiled.

Migration, only for projects with `strictNullChecks`:

- Writing is easier: `signal<Date | null>(null)`, `[min]="null"` or `[value]="null"` in Progress compile without casts. Remove any `$any(...)` or `as` added for this.
- Reading can report new errors where a value was already `null` at runtime. Use `select.activeOption()?.id`, or check the value first.
- Handlers of `valueChange`, `valueChangeCommitted` and `selected` receive `T | null`: widen a parameter typed as `string` to `string | null`. Two-way bindings such as `[(value)]` to a signal without `null` still compile, but the directive can write `null` to them.

### Calendar focus fixed after 0.20.0

- DatePicker and DateRangePicker: Page Up, Page Down and arrows that cross into another month keep the focus on the day instead of losing it to the page. The focus moves after the new month renders, and only if it was still in the grid. Keys pressed before that render are applied in order.
- Pressing a day of another month with a mouse selects it. The month changed on press, which removed the button before the release and could lose the click; now it changes on click, and the day keeps the focus.

### Website and documentation

- The installation page takes its versions from `docs/api/version-context.json`, and `pnpm docs:versions:check` fails on install commands, version tables or "candidate" mentions that do not match npm. Outdated 0.16.0/0.17.0 notes were removed from the guides.
- Unknown URLs return a real 404 page with status 404 instead of the home page with status 200. The local preview server falls back to the home page when `404.html` is missing, as Cloudflare Pages does.
- Documentation pages with long inline code, and the documentation index, no longer scroll sideways at 360 px.
- The canonical site is `https://quartz-headless.andersseen.dev` (canonical URLs, sitemap, package `homepage` and CLI links).
- README: complete list of pieces and an explicit note that the screen-reader review is pending. ROADMAP: one current status; earlier ones moved to its history.

### 0.20.0 (engineering milestone 0.40)

Published 2026-12-22 with both manual accessibility gates waived by the maintainer ([record](docs/releases/0.20.0-acceptance.md)). Baseline: published 0.19.0. API guard: 0 BREAKING, 24 ADDITIVE against the real 0.19.0 packages. Handoff for Volt UI: [docs/integrations/volt-ui-0.40-handoff.md](docs/integrations/volt-ui-0.40-handoff.md). Record: [docs/releases/0.40-acceptance.md](docs/releases/0.40-acceptance.md).

- Popover: `showDelay` / `hideDelay` on `qzPopoverTrigger` (default `0`, unchanged behaviour).
- Menu: `triggers` (`click` | `hover` | `focus`, combinable; default click), `showDelay`, `hideDelay`, `openWithoutFocus()`. Hover and focus never steal focus; keyboard and touch always work; the pointer can cross to the portaled panel and submenus; Escape is not undone by the pointer or focus still present.
- Menu fix: pressing the trigger of an open menu closes it (it was closed as an outside press and reopened by the click); Arrow Down/Up on the trigger of an open menu enter it; Escape on the trigger closes or cancels a delayed open.
- Internal (not exported) interaction scheduler shared by Popover and Menu; Tooltip and Navigation Menu are unchanged.
- Select and Combobox fix: a listbox wrapped in another element no longer shares its generated id with the wrapper, so `aria-controls` resolves to the listbox; Select no longer overwrites a consumer id on that wrapper.
- Accessibility review contract: rows 3 (Select) and 5 (Combobox) corrected to the implemented focus model; the Select focus model is now documented. Select behaviour and Combobox announcement timing are unchanged.
- Docs: the published baseline moved from 0.17.0 to 0.19.0 (`docs/api/baselines/0.19.0`); the upgrade harness now starts from 0.19.0.

Migration: [upgrading to 0.20](src/content/docs/migration/upgrading-to-0-20.md).

### 0.19.0 candidate (engineering milestones 0.37–0.39)

Not published. The 0.19.0 candidate supersedes the never-published 0.18.0 candidate; the migration baseline remains npm 0.17.0. API guard: 0 BREAKING, 7 ADDITIVE. Handoff for Volt UI: [docs/integrations/volt-ui-0.39-handoff.md](docs/integrations/volt-ui-0.39-handoff.md). Record: [docs/releases/0.39-acceptance.md](docs/releases/0.39-acceptance.md).

- Combobox: add `qzComboboxAnchor` / `ComboboxDirective.overlayAnchor` to anchor and size the popup from a wrapping field.
- Combobox: editing the text of a selected option no longer rewrites the input or moves the caret.
- Select: the listbox registration survives popup closing (persistent projected lists, virtualized lists in a Dialog).
- Menu: submenu ownership no longer depends on where the submenu template is declared; the deferred opening focus yields to newer key presses; `opened`/`closed` and item-click contracts are pinned and documented.
- Overlay: the wrapper measures by content (`width: max-content; max-width: 100vw`), so a surface is not wrapped before it is positioned.

Migration: [upgrading to 0.19](src/content/docs/migration/upgrading-to-0-19.md).

### Accessibility and screen-reader checks (included in 0.19.0)

- Make tooltips hoverable and accessible from wrapped keyboard triggers, and keep focus-opened tooltips aligned on scroll.
- Use visible Combobox trigger text as its accessible name. Icon-only triggers should provide a label.
- Keep actionable toasts open by default and add Enter and double-click collapse to splitters.
- Add native VoiceOver and NVDA CI checks with captured speech evidence.

See [release acceptance](docs/releases/0.19.0-acceptance.md).

### Overlay and selection (0.35 engineering milestone)

- Added consumer-owned portals, configurable offsets, collision padding, shift, fallback placements and scroll policies.
- Shared first-position handling for template and string tooltips and guarded deferred selection work across open sessions.

Engineering milestone 0.32 (not an npm version; no package change). Record: `docs/releases/0.32-acceptance.md`.

### Release tooling (0.32)

- Manual review evidence must match the publication tarball hashes; `pnpm release:candidate` fetches the hosted candidate; publishing accepts only an eligible `main` commit; the environment must deploy from `main` only.

Engineering milestone 0.31 (not an npm version). Record: `docs/releases/0.31-acceptance.md`.

### Changed (0.31) — behaviour and accessibility, no API change

- **Toast:** removing a toast that holds focus (close, action, `dismiss`, `dismissAll`, `maxVisible` eviction) returns focus to the element the user came from, when it can still take focus. Focus outside the toast is never moved.

### Fixed (0.31)

- Public site, README and docs no longer attribute the candidate's Angular 22 support to the published `0.16.0`, and no longer claim zero CSS (no theme is shipped; structural styles are).
- The NavigationMenu delayed-hover tests no longer depend on runner speed.

### Security / tooling (0.31)

- Every external GitHub Action is pinned to a full commit SHA; workflow token permissions default to `contents: read`.

**Published `0.17.0`** (prepared by engineering milestone 0.28 and released after 0.36). Against the published `0.16.0` tarballs: 0 BREAKING, 7 ADDITIVE
([compatibility report](docs/releases/0.17.0-compatibility-report.md); [migration guide](src/content/docs/migration/upgrading-to-0-17.md)). Record: `docs/releases/0.28-acceptance.md`.

Engineering milestone 0.29 adds Core corrections to the same candidate (no export or signature change). Record: `docs/releases/0.29-acceptance.md`.

Engineering milestone 0.30 cleans the candidate's surface before first publication. Record: `docs/releases/0.30-acceptance.md`.

### Changed (0.30)

- **Overlay:** `qzOverlayTrigger` no longer sets `aria-haspopup="true"` (read as "menu"). Supply the value that matches your popup; `aria-expanded` and activation are unchanged. Observable change against `0.16.0`.
- **Splitter:** Arrow/Home/End pressed with Alt, Ctrl, Meta or Shift are no longer consumed and no longer move the separator.

### Removed (0.30) — never published

- `AccordionItemDirective.blurredThisTask`, `DraggableDirective.onPress`, `TreeService.tabbableId`, `StepperDirective.hasPanelFor`: implementation details, now internal. None exists in `0.16.0`; behaviour is unchanged.

### Fixed (0.29)

- **Scroll lock:** releasing restores an inline `overflow-x`/`overflow-y` and `!important` priority (they were erased), and leaves no empty `style` attribute.
- **Focus:** content of a closed `<details>` is not focusable; a radio group with a checked member is one Tab stop and a focus trap no longer leaks Tab from it.
- **Collections:** arrows, Home/End and typeahead follow the rendered order after a keyed reorder.
- **Overlay:** padding/border changes and `setAnchor` re-position; no frame is scheduled after a synchronous close; the portal container is removed with the application.
- **Dismiss:** Escape during text composition no longer closes the layer.
- **Splitter:** disabling mid-drag ends the drag; the container is measured on every move.

### Changed (0.28)

- **Navbar:** `qzNavbarTrigger` no longer sets `aria-haspopup="menu"` (it is a disclosure); `aria-expanded`/`aria-controls` are unchanged.
- **Tree:** the selection contract is documented and pinned by tests (single/multi, re-activation, disabled, focus is not selection, custom templates).
- **Accordion:** focus-recovery state moved to an internal module; `AccordionItemDirective.blurredThisTask` is deprecated (never in a published release). Nothing was removed.
- **Versions:** `@quartz-headless/core` and `@quartz-headless/primitives` `0.17.0`; Primitives peers Core `^0.17.0`.

### Fixed (0.28, found by running one app on published 0.16.0 and on the candidate)

- **Tree:** `Enter`/`Space` on a nested node no longer also reaches its ancestor (the ancestor was selected instead of the focused node in 0.16.0).
- **SSR:** generated `qz-*` ids survive hydration (a module counter made server and browser ids differ in 0.16.0).

### Tooling and documentation (0.28)

- `pnpm verify:consumer:upgrade`: published 0.16.0 → candidate tarballs, strict AOT, SSR, hydration; proves the documented migration is necessary and sufficient. Manual accessibility evidence is now review-file based and bound to the candidate.
  The `verify:consumer:cli` harness serves through an identity-verified server (the root cause of the 0.27 failure is not proven).
- Migration guide `upgrading-to-0-17`, `0.17.0` acceptance record, [accidental public API](docs/api/accidental-public-api.md).

Engineering milestone 0.27 — public surface hardening (not released; no version change). Record: `docs/releases/0.27-acceptance.md`. The 0.25 notes below still apply to the next release.

### Added (0.27)

- `DraggableDirective.onPress`, `TreeService.tabbableId`, `StepperDirective.hasPanelFor`: host/implementation hooks required by the fixes below (0 BREAKING, 3 ADDITIVE in the API guard).
- Installed-package consumer route `/surface` and `consumer/e2e/surface.spec.ts` for Virtual Scroll, Drag & Drop (+ accessible alternatives), Tree, Navbar and Stepper (additional evidence; not a Volt row).

### Fixed (0.27)

- **Tree:** a child node no longer selects, toggles or moves its ancestors (nodes nest inside their parent's `treeitem`); controls inside a custom node template (`button`, `a[href]`, `input`, …) keep their own click/keyboard events
  (Space and arrows in an input are no longer cancelled); exactly one visible, enabled treeitem is tabbable (a disabled first node or a hidden active node no longer breaks Tab); disabled nodes are inert; selection is pruned to surviving ids when `nodes`
  change; loads resolving after destroy are discarded; `aria-multiselectable` on `role="tree"`. **Migration:** a custom template that relied on clicking an inner `<button>` to also select the row should call `select()` / `toggle()` from the template context.
- **Drag & Drop:** the drag state and drag image are released when the source is destroyed mid-drag; a rejected drop zone no longer breaks highlighting of later drags; the innermost drop zone/draggable owns `drop`, `dragstart` and `dragend`;
  `qzDraggableHandle` works with real browser drags; no throw without a `DataTransfer`; the drag image carries no duplicate ids and is `aria-hidden`. The guide no longer claims keyboard/touch support and documents consumer-owned accessible alternatives.
- **Virtual Scroll:** invalid `itemSize` (≤ 0, `NaN`, `±Infinity`) and `buffer` no longer produce negative heights or `NaN` indexes; the window is computed from the clamped scroll offset (no blank viewport after a shrink); `scrollToIndex`/`scrollToOffset` clamp
  and ignore non-finite input; the host's scroll offset is adopted on measure; one resize owner.
- **Navbar:** `aria-controls` is emitted only while a menu is rendered; scroll state follows the page scroller or any scrolling ancestor and ignores unrelated scrollers; turning `scrollLock` off while open releases it.
- **Stepper:** steps disabled through `qzStepDisabled` are no longer default, arrow or type-ahead targets; step/panel registries are reactive (dynamic insertion updates `completed` and `aria-controls`); `aria-controls` only references a rendered panel;
  keys typed in panel form fields are no longer cancelled; recovery after removing the active step never bypasses linear navigation; `next()`/`previous()` no longer move backwards from a disabled active step.

### Deprecated (0.27)

- `TreeNodeComponent.isFirst` (no effect any more; the tab stop is derived).

### Documentation (0.27)

- Contracts for the five families in their guides; `docs/api/v1-scope.md` recommendations; reconstructed `docs/releases/0.26-acceptance.md` (the original was never committed).

Engineering milestone 0.25 — assistive technology & accessibility contracts (not released; no version change). Record:
`docs/releases/0.25-accessibility-acceptance.md`. If merged before 0.16.1 is published, see the scope note in `docs/releases/0.16.1-acceptance.md`.

### Added

- `ComboboxStatusDirective` (`[qzComboboxStatus]`): a polite, atomic status region whose settled `status()` / `count()` drive a consumer-written,
  localizable result-count announcement. Settles `delay` ms (default 300) after the last change, publishes nothing during IME composition or while the
  popup is closed, never republishes an identical state, never touches focus, the listbox or `aria-activedescendant`.
- `ComboboxDirective.optionCount`: number of rendered options (also for template-driven options).
- `FormFieldDirective.showInvalid`: the state exposed as `aria-invalid`.
- `ToastOptions.closeLabel` / `Toast.closeLabel` / `DEFAULT_TOAST_OPTIONS.closeLabel` (`'Close notification'`): localizable close-button name.

### Changed

- FormField with Angular Forms: `aria-invalid="true"` now requires the control to be invalid **and** touched or dirty, so an untouched required field is
  no longer announced as invalid (ARIA authoring requirement). `markAllAsTouched()` on submit exposes all errors; `data-invalid` still reflects raw
  validity. **Migration:** if you relied on `aria-invalid` on pristine controls, mark them touched; manual `[invalid]` usage is unchanged.
- Toast: the live region (`role="alert"` for errors, `role="status"` otherwise, `aria-atomic="true"`) moved from `.qz-toast` to a new `.qz-toast__body`
  that holds only the message or custom content; it is attached empty and filled one frame later (`data-qz-announced`). Built-in actions and the close
  button are no longer part of the announcement. **Migration:** selectors such as `.qz-toast[role="status"]` should target `qz-toast [role="status"]`;
  `.qz-toast__content > .qz-toast__title` becomes `.qz-toast__content .qz-toast__title`.

### Fixed

- FormField: labels, descriptions and errors belong to their nearest field, so nested fields no longer collect each other's parts.
- Combobox: after typing, the first rendered option becomes active even when the re-filtered list keeps an earlier option element (the
  re-activation now runs after render instead of in an animation frame that could precede it).
- CLI: `quartz add combobox | listbox | select` now copies every file their `index.ts` re-exports (group directives, `combobox-request.ts`).

## [0.16.1] — pending guarded publication

Patch release of `main` for consumers on Angular 22 and SSR. Acceptance record: `docs/releases/0.16.1-acceptance.md`.

### Fixed

- Angular 22 support: peers of both packages are `^21.2.0 || ^22.0.0` (was `^21.0.0`). npm no longer reports `@quartz-headless/*` as `invalid` on Angular 22, so `legacy-peer-deps` is no longer needed. Angular 21.0/21.1 were never buildable (the Toast template uses an arrow function, which needs 21.2), so the lower bound only corrects the declared range. Verified on Angular 21.2.0, 21.2.x and 22.2.x consumer fixtures (strict AOT, SSR, hydration; Chromium, Firefox, WebKit).
- `TooltipDirective`: pressing the trigger (`pointerdown`) hides the tooltip immediately and keeps it hidden while the pointer stays on the trigger, so a button that opens a modal dialog no longer leaves its tooltip (`z-index: 9999`) above the backdrop. It shows again when the pointer leaves and re-enters, or on a new focus after focus has left the trigger. A pending show is cancelled by the press. Focus moving into a modal (`aria-modal="true"` or a modal `<dialog>`) and the window losing focus also close it. Programmatic `show()` is unaffected.
- SSR: generated DOM ids no longer leak across server requests (identical requests rendered `qz-radio-3` then `qz-radio-7`) and now match on the client after hydration.
- Combobox: a lagging post-typing frame no longer undoes `ArrowDown` navigation.
- Accordion: removing the focused open trigger no longer drops focus to `<body>` in Chromium.
- Sidebar: the off-canvas overlay no longer opens on first render at a mobile width.
- NavigationMenu: the plain `<ul>` list no longer carries `aria-orientation` (axe `aria-allowed-attr`).

### Added

- `QzIdGenerator` (`@quartz-headless/core`): the application-scoped id generator behind the SSR fix.
- `AccordionItemDirective.blurredThisTask` is a public member (implementation detail of the Accordion focus fix; do not depend on it).

### Documentation

- Tooltip docs and README: styling hooks of the text tooltip (`.qz-tooltip`, `[data-qz-tooltip]`, `role="tooltip"`, `data-side`/`data-placement`) with a design-token CSS example, and the press/dismiss behaviour.

### Notes

- Released as a patch by maintainer decision: the two additions above are incidental to bug fixes, and every other change is a fix or a peer-range correction. No breaking API change (API guard against the published 0.16.0: 0 BREAKING).
- The repository engineering milestones below (0.17–0.23) are included in this source but are not separate npm releases.

## Repository engineering since 0.16.0 (included in 0.16.1)

### 0.19 acceptance and pre-beta stabilization (engineering only — not accepted, not released; see `docs/releases/0.19-acceptance.md`)

#### Added

- Manual assistive-technology review tooling: `consumer/manual-review/scenarios.json` (the 14 matrix rows as data), a generated accessible review index served by `pnpm review:manual` (steps, keys, expected focus and announcements, exact installed versions and tarball hashes, results recorder exporting JSON/Markdown), and `pnpm review:manual:check` (fails if the scenarios and `docs/releases/0.17-manual-a11y.md` disagree).
- `/autofill` lab in the consumer fixture and `scripts/consumer/autofill-real-browser.mjs`, which drives real Google Chrome's own autofill engine; `docs/releases/0.19-autofill-verification.md` records the procedure, evidence and limits.
- `docs/releases/BETA_ADOPTION_KIT.md`, `docs/roadmap/0.19-acceptance-beta-readiness.md`, `docs/releases/0.19-acceptance.md`.

#### Fixed

- Docs site: every live demo `@defer (on idle)` block now has an `@error` fallback. An aborted lazy-chunk request (navigation during load, or a network failure) was reported by Angular as an unhandled NG0750 "ERROR Error", the cause of the intermittent Firefox failure at `e2e/docs.spec.ts:467`. Regression test added.
- Consumer fixture: the FormField async-validator test no longer depends on a 150 ms window being observable between polls.

#### Changed

- Volt parity: `autofill` promoted from C to V (32 V / 0 C / 14 N), scoped to Chrome; Firefox and Safari remain unverified and the manual matrix row stays PENDING.

### 0.18 distribution, release engineering and API freeze candidate (in progress — not released; see `docs/releases/0.18-acceptance.md`)

#### Added

- Build-once release pipeline: a `package` job packs both tarballs and writes `release-manifest.json` (sha256, npm integrity, source commit, toolchain, exports, peers); the consumer matrix installs those exact tarballs (`QUARTZ_RELEASE_ARTIFACTS`) and the publish job uploads the same files with npm provenance. `scripts/release/` implements packaging-contract checks, semver/pre-release policy (`latest` for stable, `next` for `-beta.N`/`-rc.N`, exact Core pin for pre-releases), fail-closed registry lookups, partial-publication reconciliation and GitHub Release metadata bound to the validated commit; a rehearsal suite exercises it against a fake registry.
- API guard now snapshots selectors, `exportAs`, inputs/models/outputs, public members, type aliases and `DEFAULT_*` values, reports field-level `BREAKING`/`ADDITIVE` changes and supports `--baseline <dir>`. Generated `docs/api/API_INVENTORY.md` (`pnpm api:inventory[:check]`), `docs/api/FREEZE_POLICY.md`.
- `docs/releases/RELEASE_RUNBOOK.md`, 0.5→1.0 migration page, "Recipes for real applications" guide verified against the consumer fixture, `SUPPORT.md`, `SECURITY.md`, `CONTRIBUTING.md`, issue and PR templates.
- `consumer/run.mjs --stage serve` for the manual screen-reader matrix.

#### Changed

- `pnpm publish:lib` is disabled; publication happens only through the guarded workflow. Repository instructions (AGENTS.md, CLAUDE.md, `docs/ai/*`) updated to the branch-first, artifact-based release process.
- Publish concurrency: one publisher at a time (`quartz-npm-release`), re-runs verify and skip versions already published with identical integrity and stop on any difference.

### 0.17 consumer compatibility (in progress — not yet released; see `docs/releases/0.17-acceptance.md`)

#### Added

- Real-consumer validation (`consumer/`, `scripts/consumer/`): an Angular standalone, zoneless app installed from packed tarballs outside the workspace, with strict AOT (`strictTemplates`, `skipLibCheck: false`, a negative invalid-binding proof), a real Angular SSR server, hydration checks (no errors, no replaced server nodes, no duplicate ids, no dangling ARIA) and a 271-test Playwright suite in Chromium, Firefox and WebKit, run on three fixtures with their own lockfiles: Angular 21.2.0 (declared minimum), 21.2.25 and 22.2.4.
- `QzIdGenerator` (`@quartz-headless/core`): application-scoped DOM id generator.
- CLI source-copy consumer (`pnpm verify:consumer:cli`), bundle-size/tree-shaking measurement with regression budgets (`pnpm verify:bundle`, `docs/releases/0.17-bundle-size.md`) and a generated parity evidence matrix (`pnpm verify:evidence`, `docs/releases/0.17-evidence-matrix.md`).
- CI: fast `consumer-smoke` PR gate and a release `consumer-matrix` / `cli-consumer` that publication depends on.
- `docs/compatibility.md`, a manual assistive-technology matrix (pending) and Doqs guides for compatibility, consumer testing and the CLI.
- `docs:check` fails when a shipped chunk contains an application component that skipped AOT compilation.

#### Changed

- Angular peers are `^21.2.0 || ^22.0.0` (was `^21.0.0`). Angular 21.0 fails to build: the Toast template uses an arrow function, which needs Angular 21.2.
- `quartz add` now plans before it writes, refuses to overwrite modified files without `--force`, is repeatable, rolls back on write failure, supports `--dry-run` and `--output=<dir>`, rejects unknown flags and missing values, and uses documented exit codes (2 usage, 3 unknown component, 4 conflict, 5 missing source, 6 I/O).
- Volt parity: `accordion`, `sidebar`, `form-field`, `input-otp` and `file-upload` are now V (31 V / 1 C / 14 N). `autofill` stays C: genuine browser autofill cannot be produced by automation.

#### Fixed

- SSR: the 33 module-level id counters leaked across requests (identical requests rendered `qz-radio-3` then `qz-radio-7`) and never matched the client; ids now come from `QzIdGenerator`.
- NavigationMenu: the plain `<ul>` list no longer carries `aria-orientation` (axe `aria-allowed-attr`).
- Accordion: removing the focused open trigger no longer drops focus to `<body>` in Chromium (it blurs the trigger before teardown).
- Sidebar: the off-canvas overlay no longer opens on first render at a mobile width (hydrated pages opened a scroll-locked overlay on load).
- Docs site build: the client and SSR environments are built sequentially. Parallel builds shared one Analog AOT output map that the first finishing environment cleared, so lazily transformed pages shipped un-compiled and failed with "JIT compiler unavailable" (roughly every second warm build).

## [0.16.0] — 2026-10-29

### Added (0.16)

- 0.16 Drawer, Resizable and floating API completeness (`docs/releases/0.16-acceptance.md`):
  - `DrawerService` (`@quartz-headless/primitives`): a side-anchored modal on `DialogService` with physical (`left|right|top|bottom`) and writing-direction-aware (`inline-start|inline-end`) sides, `resolveDrawerSide`, `DEFAULT_DRAWER_CONFIG`.
  - Dialog exit presence: `DialogConfig.presence` and `panelAttributes`, `DialogRef.state()` and `DialogState`; panel, wrapper and backdrop expose `data-state` (`opening` → `open` → `closing`). The panel stays mounted until the consumer's CSS `transitionend`/`animationend` (or a duration-based safety timer); reduced motion, no transition and host destruction remove it immediately. `closed$` still fires exactly once.
  - Overlay arrow geometry in Core: `calculateArrowGeometry`, `applyArrowAttributes`, `placementSide`, `OverlayArrowGeometry`, `OverlayArrowOptions`, `OverlaySide`; `OverlayConfig.arrowSize`/`arrowPadding`/`context`, `OverlayPosition.arrow`, `OverlayRef.position`.
  - Tooltip and Popover arrows: `tooltipArrowSize`/`tooltipArrowPadding` and `arrowSize`/`arrowPadding`, `arrow()`/`resolvedPlacement()` signals, `data-side`/`data-placement`/`--qz-arrow-x|y` on the surface, reactive template context (`TooltipContext`, `PopoverContext`).
  - Menu `MenuGroupDirective` and `MenuLabelDirective` (named groups; radio groups can be labelled too).
  - Splitter (Resizable): `disabled` input, `resizing()` signal and `data-qz-resizing`, `lostpointercapture` handling, RTL-mirrored pointer and arrow behavior, bounds sanitization and re-clamping; CLI `quartz add drawer` and `quartz add resizable` (alias of `splitter`).
  - Docs: Drawer and Resizable pages, arrow and group sections for Tooltip, Popover, Menu and Splitter, five demos and four playgrounds; `e2e/floating-016.spec.ts` and a 0.16 consumer fixture.

### Changed

- `SplitterHandleDirective` now reports WAI-ARIA `aria-orientation` as the separator's own axis: a horizontal container's handle is `aria-orientation="vertical"` (previously it copied the layout orientation).
- The secondary Splitter panel takes the remaining space (`flex: 1 1 0%`) instead of an explicit `100 - position` percentage, so a handle with its own thickness no longer overflows or clips it.
- `SplitterService.updateConfig`/`setPosition` sanitize non-finite values, raise `maxSize` to `minSize` when inverted and re-clamp the current position.
- Package versions are `0.16.0` with a `^0.16.0` Core peer (lockstep). 0.13.0–0.15.0 are published only from the dedicated source snapshots recorded in the 0.16 acceptance record; this release does not reuse immutable versions.

### Fixed

- CLI registry: `dialog` now includes `modal-isolation.ts`, and `splitter` declares its `directionality` dependency.

### Added (0.14–0.15, release pending)

- Initial 0.15 feedback and value-indicator APIs: Progress, Meter, Avatar and Toast template/component content with actions. Validation and release remain blocked pending the earlier 0.13/0.14 release reconciliation; see `docs/releases/0.15-acceptance.md`.
- Initial 0.14 FormField, InputOTP, autofill and native file selection/dropzone APIs, optional Forms integration, CLI registration and Doqs documentation. Acceptance and release checks are still in progress; see `docs/releases/0.14-acceptance.md`.

## [0.13.0] — post-merge E2E failed; release pending

Target: `@quartz-headless/core@0.13.0` and `@quartz-headless/primitives@0.13.0`. PR #43 merged the 0.13 implementation, but its merge workflow published that source under 0.12.0. PR #44 merged the version correction, but post-merge workflow `40526751145` failed E2E, so npm publication, Pages deployment and GitHub release were skipped. Resolve that gate before 0.14 can proceed.

### Added

- Toolbar with roving focus, dynamic order, orientation and RTL behavior.
- NavigationMenu with delayed hover, keyboard navigation, nonmodal overlay content and dismissal.
- Pagination with a bounded one-based page model, native boundary states and focus recovery.

### Changed

- Accordion adds container disabled state, horizontal/RTL navigation and required-open accessibility semantics.
- Sidebar acceptance coverage now exercises collapsed versus closed state, focus trapping, Escape restoration and scroll-lock cleanup.
- Added Doqs docs, live demos/playgrounds, CLI source-copy entries and public API reference for the new primitives.

## [0.12.0] — published 2026-10-27 (source/version discrepancy)

Release target: `@quartz-headless/core@0.12.0` and `@quartz-headless/primitives@0.12.0`. Adds the
local-civil-date calendar foundation, DatePicker and DateRangePicker, optional Forms adapters,
Doqs documentation and live examples. Evidence: `docs/releases/0.12-acceptance.md`.

The immutable packages and `v0.12.0` were published from commit `274745f`, which also included the
0.13 implementation. See the acceptance record and the 0.13 version-reconciliation PR.

### Added

- **Calendar:** shared month grid, locale-aware labels, keyboard focus, min/max and disabled-date constraints.
- **DatePicker:** controlled `Date | null` selection with keyboard, pointer, RTL and Forms behavior.
- **DateRangePicker:** partial and complete `{ start, end }` selection, reverse normalization and blocked-span validation.
- **Forms:** `DatePickerControlDirective` and `DateRangePickerControlDirective` in `QUARTZ_FORMS`.
- **Documentation:** DatePicker/DateRangePicker pages, real demos and interactive playgrounds.

## [0.11.0] — 2026-10-24

Release target: `@quartz-headless/core@0.11.0` and `@quartz-headless/primitives@0.11.0`. Range and toggle
controls with Angular Forms adapters. Evidence: `docs/releases/0.11-acceptance.md`.

### Added

- **RangeSlider:** `RangeSliderDirective`, `RangeSliderTrackDirective`, `RangeSliderRangeDirective`, `RangeSliderThumbDirective` (`qzRangeSliderThumb="low|high"`), `RangeSliderValue` (`{ low, high }`), minimum distance, non-crossing thumbs, nearest-thumb track press, RTL/vertical, `--qz-range-*` CSS variables. CLI: `quartz add range-slider`.
- **Slider:** `valueChangeCommitted` (user changes only), `isDisabled`/`setFormDisabled()`, `bounds`, development warning for an unnamed thumb.
- **ToggleGroup:** `allowDeselection` (single mode, default `true`), `valueChangeCommitted`. **Toggle:** `isDisabled`/`setFormDisabled()`.
- **Forms:** `SliderControlDirective` (`number`), `RangeSliderControlDirective` (`{ low, high }`), `ToggleControlDirective` (`boolean`), `ToggleGroupControlDirective` (scalar/`null` or array), all in `QUARTZ_FORMS`.
- **Documentation:** RangeSlider page, rewritten Slider/Toggle/ToggleGroup pages, playgrounds for Slider/RangeSlider/Toggle/ToggleGroup, migration guide 0.10 → 0.11.
- **Tests:** unit coverage for the numeric contract, RangeSlider, committed outputs and the four adapters; `e2e/range-toggle.spec.ts` (Chromium, Firefox, WebKit, axe); the consumer smoke compiles the new surface under strict templates.

### Changed

- Slider numeric contract: integer-scaled arithmetic (no decimal drift), `max` is always on the grid, invalid `step` is `1`, `NaN`/`±Infinity` writes clamp, swapped/non-finite bounds are repaired.
- Slider gestures end on `pointercancel`, `lostpointercapture`, disabling and destroy; only the primary button starts a drag; the root sets `touch-action: none`.
- `ToggleGroupDirective.isPressed` follows `type` (an array in single mode, or a scalar in multiple mode, presses nothing).

### Fixed

- `ToggleGroup` rendered `aria-orientation` on its `role="group"` host, which ARIA does not allow (found by axe); removed (use `data-qz-orientation`).
- Slider `End`/`PageUp` could not reach `max` when the range was not a multiple of `step`.

## [0.10.0] — 2026-10-24

Release target: `@quartz-headless/core@0.10.0` and `@quartz-headless/primitives@0.10.0`. Advanced
selection plus the official documentation migrated to Doqs. Evidence: `docs/releases/0.10-acceptance.md`;
Doqs integration findings: `docs/integrations/doqs-feedback.md`.

### Added

- **Select:** `multiple` with `[(values)]`, `closeOnSelect`, `valuesChangeCommitted`, `selectedValues`, `selectedLabels`, `isEmpty`, `data-qz-placeholder`, `aria-multiselectable`; `SelectGroupDirective`, `SelectGroupLabelDirective`, `SelectSeparatorDirective`.
- **Listbox:** `ListboxGroupDirective`, `ListboxGroupLabelDirective`, `ListboxSeparatorDirective`.
- **Combobox:** `multiple`/`values`, `allowDeselect`, `status`, `valueChangeCommitted`, `valuesChangeCommitted`, `queryChanged`, `touched`, group directives, `createLatestRequest()`.
- **Forms:** `ComboboxControlDirective` (in `QUARTZ_FORMS`); `SelectControlDirective` handles `multiple`.
- **Documentation:** Doqs (`@doqs/analog@0.10.0`) replaces the custom docs layout: prerendered Markdown, search, generated API reference, live demos and playgrounds of real primitives.

### Changed

- Combobox: input events during IME composition no longer filter or rewrite the query; editing a selected value reports `valueChangeCommitted(null)`; the input is natively `disabled` when disabled; `closeOnSelect` defaults to `true` (single) / `false` (multiple).
- Select: a scroll already in flight when the popup opens no longer dismisses it.
- Website: component pages moved to `/docs/core/*` and `/docs/primitives/*`; old root URLs redirect permanently. Cloudflare Pages now serves `dist/analog/public`.

### Fixed

- Virtual scroll no longer throws while prerendering on a server DOM without `getBoundingClientRect`.

## [0.9.0] — 2026-10-23

Release target: `@quartz-headless/core@0.9.0` and `@quartz-headless/primitives@0.9.0`.
Selection, controls and Angular Forms consolidation plus the Volt UI parity contract. Details and
evidence: `docs/releases/0.9-acceptance.md`; inventory: `docs/api/volt-parity.md`.

### Added

- **Angular Forms:** optional entry point `@quartz-headless/primitives/forms` with
  `CheckboxControlDirective`, `SwitchControlDirective`, `RadioGroupControlDirective`,
  `SelectControlDirective`, `ListboxControlDirective` and `QUARTZ_FORMS`. `@angular/forms` is an
  **optional** peer dependency; the main entry never imports it.
- `valueChangeCommitted` output on RadioGroup, Select and Listbox; `touched` output on Select;
  `isDisabled` / `setFormDisabled()` on Checkbox, Switch, RadioGroup, Select and Listbox.
- Select: the popup listbox is named from the trigger (`aria-label`, `aria-labelledby`, or the trigger
  itself) unless labelled explicitly.
- `docs/api/volt-parity.md` (46-row Volt headless parity matrix), `/e2e-forms` fixture and
  `e2e/forms.spec.ts` (Chromium, Firefox, WebKit, RTL, axe), Forms and contract specs, Forms AOT
  coverage in the installed-tarball consumer fixture.

### Changed

- Roadmap: Volt UI parity is mandatory for 1.0; seven parity minors (0.10–0.16) now precede consumer
  compatibility (0.17, formerly 0.10) and the release freeze (0.18, formerly 0.11).
- `SelectOptionDirective.label` is now `() => string` (default: the option text); the template
  syntax `[qzSelectOptionLabel]` is unchanged.
- Primitives peer on `@quartz-headless/core@^0.9.0`.

### Fixed

- Select typeahead threw for options without an explicit label.
- Select Tab left focus in the portal; it now returns focus to the trigger first.
- RadioGroup cleared the bound value when the checked radio (or the whole group) was destroyed.
- Tabs and Accordion rewrote the bound value during teardown; Tabs emitted `aria-controls` for panels
  that did not exist.

## [0.8.0] — 2026-10-23

Release target: `@quartz-headless/core@0.8.0` and `@quartz-headless/primitives@0.8.0`.
Floating surfaces and feedback consolidation; no public export or signature changes.
Details and evidence: `docs/releases/0.8-acceptance.md`.

### Added

- **Dialog:** true modal isolation — the background becomes `inert` (`aria-hidden` fallback) while
  a modal is open and is restored exactly on close; works for nested modals and out-of-order
  closes, and leaves Menu/Popover/Select panels opened from the dialog (and the Toast portal)
  operable. Optional `DialogConfig.ariaLabel`.
- Cross-primitive Playwright coverage (`e2e/floating.spec.ts`, fixture `/e2e-floating`) in
  Chromium, Firefox and WebKit, including `@axe-core/playwright` scans of open states.
- Toast container CSS variables: `--qz-toast-inset`, `--qz-toast-gap`, `--qz-toast-max-width`,
  `--qz-toast-z-index` (defaults equal the previous fixed values).

### Fixed

- **Dialog / Overlay:** destroying a Dialog's host (route change) while a Menu/Popover opened from
  it was open left the dialog, backdrop, scroll lock and focus trap behind and never emitted
  `closed$`: `OverlayRef` and `DialogService` re-destroyed a view Angular was already destroying,
  which made Angular skip ancestor cleanup. `closed$` subscribers can now write signals during
  such closes.
- **Dialog:** `aria-labelledby` / `aria-describedby` no longer point to elements that do not
  exist; an unnamed dialog logs a development-mode warning; `closed$` emits once even if
  teardown throws.
- **Tooltip:** no longer overwrites or deletes a consumer's `aria-describedby`; hover and focus
  are tracked independently (the tooltip stays while either remains); overlapping `hide()` calls
  no longer orphan a timer; the string tooltip's positioning frame is cancelled on teardown;
  content changes while visible update the tooltip; a consumer `id` on a template tooltip is kept.
- **Popover:** the autofocus frame is cancelled on close/destroy; the `open` model cannot stay
  `true` while a disabled trigger refuses to open; disabling an open trigger closes it.
- **Menu:** stale focus frames are cancelled on close; hovering a plain sibling closes the open
  submenu (after the hover delay); closing a submenu no longer focuses twice.
- **Toast:** `pause()` freezes the exact remaining time; `resume()` on an unpaused toast no longer
  shifts its deadline; the progress bar is hidden from assistive technology so progress never
  re-announces; toasts are `aria-atomic`.

### Changed

- `TooltipDirective` manages `aria-describedby` imperatively (append/remove its own id).
- `@quartz-headless/primitives` now peers on `@quartz-headless/core@^0.8.0`.
- `pnpm verify:consumer` compiles the 0.8 floating APIs (Dialog context, Menu, Popover, Tooltip).

### Migration

No code changes are required. Consumers who bound `aria-describedby` dynamically on a
`[qzTooltip]` host should know Quartz now appends its id to the current value while shown.
Dialogs rely on a title bound to `ariaLabelledBy`, a valid configured id, or `ariaLabel` for an
accessible name. Content you render into `<body>` while a modal is open is treated as background.

## [0.7.0] — 2026-10-22

Release target: `@quartz-headless/core@0.7.0` and
`@quartz-headless/primitives@0.7.0`. Core consolidation; no public export or signature changes.

### Fixed

- **Focus:** `isFocusable` no longer reports plain, non-interactive elements as focusable and now
  honours detached elements, disabled `<fieldset>`, `input[type=hidden]` and `display:none`
  ancestors. `createFocusRestorer().restore()` never refocuses a removed element.
- **Layers:** stacked focus traps no longer compete for Tab (only the newest live trap per Document
  handles it; focus inside an overlay portal is left alone). Dialog closes without stealing focus
  when another layer owns it. One pointer/keyboard event is claimed by a single dismissal.
- **Overlay:** pending position frames are cancelled on close/destroy; destroyed overlays cannot
  reopen; the dismiss layer is registered once, synchronously on open, so a newer layer keeps
  Escape ownership; destroying the host view container releases the overlay and emits `closed`
  once; `OverlayTriggerDirective` no longer reports `opened` when nothing opened (SSR).
- **Collection:** removing the active item activates its nearest enabled neighbour; navigation
  from an item disabled in place continues from its position; typeahead with no match keeps the
  active item; typeahead buffers expire without a `Document` and leave no timer after `destroy()`;
  repeated registration replaces instead of duplicating.
- **Viewport:** `height()` now follows height-only window resizes; `destroy()` is idempotent and
  later `observe()` calls are inert.
- **Directionality:** `resolveDirection` skips invalid `dir` values (e.g. `auto`) and inherits.

### Changed

- Overlay repositions on window resize, overlay/anchor size changes and (when `closeOnScroll` is
  `false`) scroll; an anchor removed from the document closes the overlay.
- `flipAxis` `cross` and `both` now flip alignment as documented (previously equal to `main`).
- `pnpm verify:build` checks a declaration-based public API snapshot; `pnpm verify:consumer` now
  runs the Angular AOT compiler (`ngc`, `strictTemplates`) on the installed tarballs.
- `@quartz-headless/primitives` now peers on `@quartz-headless/core@^0.7.0`.

### Added

- `docs/ai/specs/v1-layer-composition.md`, `docs/releases/0.7-acceptance.md`, `/e2e-layers` test
  fixture and `e2e/core-contracts.spec.ts` (Chromium, Firefox, WebKit).

### Migration

See `docs/releases/0.7-acceptance.md#breaking-changes-and-migration` — notably, call
`element.tabIndex = -1` before relying on `focusSafely(div)`.

## [0.6.0] — 2026-09-06

Release target: `@quartz-headless/core@0.6.0` and
`@quartz-headless/primitives@0.6.0`.

### Added

- Phase 0.6 v1 planning artifacts: public API inventory, initial v1 scope decisions, draft
  contracts for Core/floating/selection/control behavior, Forms adapter design and 0.5 migration
  notes.

### Changed

- Coverage configuration now lives in the root Vitest workspace config, removes the obsolete
  `coverage.all` option and applies baseline thresholds for Core and Primitives source coverage.
- `@quartz-headless/primitives` now peers on `@quartz-headless/core@^0.6.0`.

## [0.4.0] — 2026-09-01

Release target: `@quartz-headless/core@0.4.0` and
`@quartz-headless/primitives@0.4.0`.

### Added

- **Sidebar.** New `qzSidebar`, `qzSidebarPanel`, `qzSidebarContent` and
  `qzSidebarTrigger` primitive with controlled open/collapsed state, push and overlay modes,
  responsive desktop/mobile mode selection, logical inline-start/inline-end sides, structural
  size hooks and overlay dismissal.
- **Navbar.** New `qzNavbar`, `qzNavbarTrigger` and `qzNavbarMenu` primitive with static/sticky
  behavior, thresholded scrolled/stuck state, scroll direction, reveal state and dismissible
  responsive menu control.
- **Stepper.** New value-based `qzStepper`, `qzStep`, `qzStepTrigger`, `qzStepPanel`,
  `qzStepperNext` and `qzStepperPrevious` primitive with linear/non-linear navigation,
  completed and disabled state, orientation, RTL keyboard focus and dynamic step recovery.
- Docs/demo pages and CLI registry entries for `/sidebar`, `/navbar` and `/stepper`.

### Changed

- `@quartz-headless/primitives` now peers on `@quartz-headless/core@^0.4.0`.
- Package verification now checks the 0.4.0 navigation and layout exports.

### Accessibility

- Sidebar and Navbar triggers expose `aria-expanded` and `aria-controls`; overlay/menu surfaces
  support Escape and outside pointer dismissal without imposing visual presentation.
- Stepper uses existing ARIA concepts instead of an invented role: buttons, `aria-current="step"`
  and trigger/panel relationships.
- Stepper keyboard navigation reuses Core Collection, including orientation and RTL-aware
  horizontal arrows.

### DX

- The new primitives are standalone, signals-first and router-agnostic.
- No shared public `NavItem` primitive was added for 0.4.0; active route matching remains
  consumer-owned until real duplication proves a useful abstraction.

### Breaking

- No public breaking changes are intended.

## [0.3.0] — 2026-09-01

Release target: `@quartz-headless/core@0.3.0` and
`@quartz-headless/primitives@0.3.0`.

### Added

- **Checkbox.** New button-first `qzCheckbox` primitive with `checked` state
  (`false | true | 'indeterminate'`), `role="checkbox"`, `aria-checked` and
  headless state hooks.
- **RadioGroup.** New standalone `qzRadioGroup` / `qzRadio` controls with
  controlled `value`, `compareWith`, disabled group/items, orientation,
  Collection-backed roving focus, DOM-order registration and RTL-aware
  horizontal keyboard navigation.
- **Toggle.** New `qzToggle` primitive for pressed/unpressed buttons using
  native button activation and `aria-pressed`.
- **ToggleGroup.** New `qzToggleGroup` / `qzToggleItem` primitive with single
  and multiple selection, roving focus, disabled skipping, loop control and RTL
  horizontal keys.
- **Slider.** New single-thumb `qzSlider`, `qzSliderTrack`, `qzSliderRange` and
  `qzSliderThumb` primitives with value normalization, decimal step rounding,
  keyboard support, Pointer Events, pointer capture cleanup, vertical and RTL
  mapping, `aria-valuetext` support and `--qz-slider-percent`.
- Docs/demo pages and CLI registry entries for `/checkbox`, `/radio-group`,
  `/toggle`, `/toggle-group` and `/slider`.

### Changed

- `DialogService` no longer applies a visual backdrop background. The backdrop
  retains structural positioning and pointer interaction hooks only.
- `@quartz-headless/primitives` now peers on `@quartz-headless/core@^0.3.0`.
- Package verification now checks the 0.3.0 control exports.

### Accessibility

- Checkbox, RadioGroup, Toggle and Slider follow their WAI-ARIA control
  semantics without rendering visual affordances.
- RadioGroup moves focus and selection together during arrow navigation, matching
  native radio group expectations.
- ToggleGroup single selection intentionally remains toggle-button semantics
  instead of radio semantics.
- Slider keyboard and pointer behavior use the same visual direction model:
  horizontal LTR increases to the right, horizontal RTL increases to the left,
  and vertical increases upward.

### DX

- The new controls use `model()` / `input()` APIs and are compatible with
  zoneless Angular usage.
- No ControlValueAccessor layer was added for 0.3.0. The Signals API is
  sufficient for this minor, and a reusable forms adapter can be revisited after
  more form-like primitives prove the duplication.

### Breaking

- No public breaking changes are intended.

## [0.2.0] — 2026-08-31

Release target: `@quartz-headless/core@0.2.0` and
`@quartz-headless/primitives@0.2.0`.

### Added

- **Core Scroll Lock.** New `createScrollLock(document)` foundation coordinates body scroll
  locking per `Document`, supports nested and independent consumers, restores the original
  `body.style.overflow`, exposes `lock()`, `unlock()` and `destroy()`, and is SSR-safe.
- **Combobox.** New editable, unstyled WAI-ARIA combobox primitive with input-owned focus,
  active-descendant suggestion navigation, Overlay positioning, filtering, disabled options,
  object values with `displayWith`/`compareWith`, controlled `value`/`inputValue`/`open`
  models and IME-safe input handling.
- **Select.** New button-triggered single Select primitive with Overlay-backed listbox popup,
  roving focus, type-ahead, disabled options, controlled `value`/`open`, object values,
  `displayWith`/`compareWith`, dismissal and RTL-aware logical placement.
- **Tabs.** New `qzTabs`, `qzTabList`, `qzTab` and `qzTabPanel` primitives with roving
  tabindex, automatic/manual activation, disabled tabs, horizontal/vertical orientation,
  stable ARIA relationships and RTL horizontal keyboard navigation.
- **Accordion.** New `qzAccordion`, `qzAccordionItem`, `qzAccordionTrigger` and
  `qzAccordionPanel` primitives with single, single-collapsible and multiple state, disabled
  items, optional `region` panels and header arrow navigation.
- **Switch.** New button-first `qzSwitch` primitive with a controlled `checked` model,
  disabled state, `role="switch"` and `aria-checked`.
- Docs/demo pages and CLI registry entries for `/scroll-lock`, `/select`, `/tabs`,
  `/accordion` and `/switch`.

### Changed

- `DialogService` now consumes Core `createScrollLock()` instead of maintaining a private
  body-overflow counter. Public dialog behavior is unchanged.
- `@quartz-headless/primitives` now declares `@quartz-headless/core@^0.2.0` as its peer
  dependency for the 0.2.0 minor line.
- Package verification now checks public exports for Scroll Lock, Combobox, Select, Tabs,
  Accordion and Switch.
- **Breaking (packaging):** Quartz now ships as two separate npm packages instead of one —
  `@quartz-headless/core` (v0.0.3, low-level infrastructure: overlay, dismiss, focus,
  collection, viewport, drag-drop, virtual-scroll, splitter) and
  `@quartz-headless/primitives` (v0.0.3, accessible UI patterns: dialog, tooltip, toast,
  tree, listbox; depends on `@quartz-headless/core` as a peer dependency). The previous
  unscoped `quartz-headless` package is **frozen** at v0.2.1 — no further releases. See
  `docs/ai/ARCHITECTURE.md` for the full rationale and dependency rules.
- `pnpm quartz add <primitive>` no longer copies Core source alongside a primitive; it now
  prints an `npm install @quartz-headless/core` instruction instead. `pnpm quartz add
<core-piece>` is unaffected (still copy-source, zero dependencies).

### Fixed

- Cloudflare Pages now deploys the static `dist/client` site rather than the failing SSR worker.
  Client-side routes use a Pages SPA fallback.

## [legacy quartz-headless@0.2.0] — 2026-08-18

### Added

- Documentation code samples now use the bundled Vertex Lite editor: syntax-highlighted,
  copyable and explicitly read-only.
- A sticky desktop sidebar regression test covers component documentation routes while the page
  scrolls.

### Changed

- Refreshed the docs installation experience with working pnpm/npm/yarn commands and the
  published `quartz-headless` package name.
- Updated the demo design system to Volt UI 1.0 and uses Angular Movement for page animation.
- Merging a version bump into `main` now publishes npm and creates the GitHub Release
  automatically; existing npm versions are safely skipped.

### Fixed

- The component navigation sidebar remains sticky on desktop instead of scrolling away with the
  documentation content.
- Component navigation now uses one responsive drawer implementation, restoring the mobile
  sidebar after the Volt UI 1.0 upgrade.
- E2E checks now assert the redesigned home copy and CTA labels instead of stale pre-redesign
  content.

## [0.1.0] — 2026-08-18

### Added

- **Listbox.** New directive-based, unstyled WAI-ARIA listbox with single/multiple selection,
  active-descendant focus, disabled options, vertical/horizontal keyboard navigation,
  Home/End, Enter/Space and type-ahead. It exposes a two-way `value` model and `compareWith`
  for object values, and is registered in the source-copy CLI and docs site.

### Fixed

- Drag-drop object configuration now consistently honors `disabled` for draggables/drop zones
  and `sortable` for drop zones, matching the public `DragDropConfig` / `DropZoneConfig` API.
- The package smoke test now correctly rejects missing `sideEffects: false` metadata.

### Changed

- npm publication is now an explicit `workflow_dispatch` action with `publish: true`; ordinary
  pushes to `main` still deploy docs but cannot fail by publishing an already-published version.
- Documentation now accurately describes Quartz as having no visual theme rather than no CSS at
  all: portal and layout primitives retain only the structural styles their behaviour requires.
- Drag & drop is described accurately as native pointer-based HTML DnD; keyboard DnD remains a
  separately scoped future primitive.

## [0.0.6] — 2026-08-18

### Added

- **Tree lazy loading.** `qz-tree` accepts an optional `loadChildren: (node) => Promise<TreeNode[]>`
  input. A node marked `hasChildren: true` fetches its children the first time it is expanded,
  exactly once — collapsing and re-expanding renders from memory. Per-node state
  (`idle | loading | loaded | error`) is exposed as signals on `TreeNodeContext`
  (`loadState`, `loading`, `error`, `retry`) and on `TreeService`
  (`loadState()`, `isLoading()`, `loadError()`, `retry()`, `hasChildren()`, `findNode()`).
  A failed load leaves the node in `error` **and collapsed**; `expandAll()` never triggers
  loads. New types: `TreeNodeLoadState`, `TreeLoadChildrenFn`; new field `TreeNode.hasChildren`.
- `TreeService.config` — the resolved configuration is now readable.
- `<qz-tree>` renders an `<ng-template>` projected as content, as an alternative to the
  `[nodeTemplate]` input (the input still wins when both are present).
- Escape dismisses an open tooltip (WAI-ARIA APG), for both text and template tooltips.
- Demo: lazy-loading section on `/tree` backed by a fake object-storage listing, including
  a branch that always fails so the error/retry path is visible.

### Changed

- **`TreeConfig.toggleOnClick` now does what it documents.** The option was read nowhere, so
  clicking a row only selected it. With the documented default (`true`) a click on a parent
  row now expands/collapses it as well as selecting it. Pass
  `[config]="{ toggleOnClick: false }"` for the previous behaviour.
- `DialogRef.closed$` (`ReplaySubject`) vs `OverlayRef.closed$` (`Subject`): the difference is
  now deliberate, documented in both files and covered by tests — a dialog is one-shot so late
  subscribers still get the close, an overlay is reusable so it must not replay. Closes P3.4.

### Fixed

- Toast position containers no longer swallow clicks. All six aria-live regions stay in the
  DOM so announcements work, but an empty one is click-through — previously each page corner
  had a ~32px dead zone that blocked the host application's own UI.
- Toast ids are now monotonic instead of random, so two live toasts can never collide and
  break `@for`'s `track toast.id`.
- Dialogs with no focusable content take focus themselves (`tabindex="-1"` on the panel)
  instead of leaving focus behind the modal.
- The dialog no longer points `aria-labelledby` / `aria-describedby` at generated ids that
  no element uses; explicitly configured ids are still applied as-is.
- Tooltip: repeated hovers no longer stack show timers; disabling a visible tooltip hides it;
  a text tooltip no longer flashes at the viewport origin before it is positioned.
- Docs: the "Custom Node Template" example on `/tree` was never rendering (the projected
  template was ignored and it read `toggle`/`select` off the node instead of the context).

## [0.0.5] — 2026-08-04

### Fixed

- Bump package version to `0.0.5` because `0.0.4` was already published to npm.
- Add `--commit-dirty=true` to `wrangler pages deploy` to avoid the "uncommitted changes"
  warning during the CI build.
- Run `pnpm test:coverage` in CI so the coverage artifact is actually populated.

## [0.0.4] — 2026-08-04

### Added

- Tooltip documentation/demo page (`/tooltip`) with interactive examples for text, placement,
  rich templates, interactive mode, and delay configuration.
- Comprehensive `TreeService` unit tests covering expansion, selection, keyboard navigation,
  type-ahead, and disabled-node handling.
- CLI smoke test (`cli/cli.smoke.spec.js`) that runs `quartz add` in a temp directory and
  verifies transitive dependency copying and resolvable cross-component imports.
- Package build smoke test (`scripts/verify-build.js`) validating `dist/quartz/` artifacts,
  metadata, and public API exports.
- E2E behavior tests for dialog (open, Escape, backdrop click, focus trap), tooltip (hover,
  focus, placement), tree (keyboard navigation, selection), and splitter (keyboard resize).
- SSR safety guards across all Angular primitives: `OverlayService`, `DialogService`, `TooltipService`, `ToastService`, `ViewportService`, `VirtualScrollDirective`, and `DraggableDirective` now avoid touching the DOM when `document.defaultView` is not available.
- Lazy toast timer: `ToastService` only starts its internal interval while there are active toasts, reducing runtime overhead.
- Comprehensive unit tests for `DialogService`, including browser behavior and an SSR-specific spec.
- This changelog.

### Changed

- CI now uses the `packageManager` pnpm version (`pnpm@10.30.1`) and runs `build:lib` +
  `verify:build` before unit tests.
- `DialogRef.closed$` now uses a `ReplaySubject(1)` so late subscribers still receive the close event, including for SSR no-op refs.

### Fixed

- Tooltip docs/demo page was referenced by the CLI registry but did not exist; it is now live.
- `VirtualScrollDirective` no longer references the global `window` object directly; it uses `DOCUMENT.defaultView` for SSR compatibility.
- Removed development warnings from the library build (`DemoPageComponent` unused import and `VoltButton` slot projection in `CodeBlockComponent`).
