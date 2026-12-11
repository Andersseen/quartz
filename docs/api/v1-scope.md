# Quartz v1 scope decisions

Status: phase 0.6 working decision record, revised in 0.9 for the Volt UI parity requirement, in 0.27 for the five non-Volt conditional families and in 0.30 with the consolidated [decision register](#v1-decision-register). These decisions translate the roadmap proposal into an
initial v1 catalogue. A future removal still needs its own compatibility change and migration note;
this file does not remove exports.

## Included in v1

| Package    | Area                      | Reason                                                             | Required before freeze                                                                                                                                                                                                                                                                                                                                        |
| ---------- | ------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core       | Collection                | Shared keyboard/active item foundation used by several primitives. | Contract verified; reorder fix in 0.29. See the Core record below.                                                                                                                                                                                                                                                                                            |
| Core       | Focus                     | Required by Dialog, Popover and layered surfaces.                  | Contract verified; closed `<details>` and radio-group fixes in 0.29.                                                                                                                                                                                                                                                                                          |
| Core       | Dismiss                   | Required for overlays and modal surfaces.                          | Top-layer ownership defined in 0.7; verified through installed packages in 0.29.                                                                                                                                                                                                                                                                              |
| Core       | Scroll lock               | Required for Dialog/Sidebar-like surfaces.                         | Nesting and exact restoration verified in 0.29.                                                                                                                                                                                                                                                                                                               |
| Core       | Directionality            | Required for RTL support across navigation and floating placement. | Explicit `refresh()`/`set()` contract (0.7); SSR/hydration verified.                                                                                                                                                                                                                                                                                          |
| Core       | Overlay                   | Required by Tooltip, Popover, Menu, Select and Combobox if kept.   | Lifecycle contract verified; tracking and cleanup fixes in 0.29.                                                                                                                                                                                                                                                                                              |
| Core       | Viewport                  | Required by responsive primitives and consumer utilities.          | SSR default documented; multi-window isolation is unit evidence only.                                                                                                                                                                                                                                                                                         |
| Primitives | Dialog                    | Core modal surface for product usage.                              | Nested modal/popup composition and modal isolation shipped in 0.8; typed close result decided against (see `v1-floating-contract.md` §8).                                                                                                                                                                                                                     |
| Primitives | Tooltip                   | Common non-interactive floating help pattern.                      | Keep non-interactive contract explicit.                                                                                                                                                                                                                                                                                                                       |
| Primitives | Popover                   | Interactive floating surface used where Tooltip is insufficient.   | Close reasons and focus rules.                                                                                                                                                                                                                                                                                                                                |
| Primitives | Menu                      | Common application/menu pattern.                                   | Submenu and checked/radio item contracts.                                                                                                                                                                                                                                                                                                                     |
| Primitives | Listbox                   | Selection base for consumers and composed controls.                | Object identity and dynamic option recovery.                                                                                                                                                                                                                                                                                                                  |
| Primitives | Select                    | High-value composed control.                                       | Forms adapter in 0.9 and external consumer fixture.                                                                                                                                                                                                                                                                                                           |
| Primitives | Tabs                      | Common navigation/disclosure primitive.                            | Dynamic tabs and activation mode tests.                                                                                                                                                                                                                                                                                                                       |
| Primitives | Accordion                 | Common disclosure primitive.                                       | Single/multiple/collapsible contract.                                                                                                                                                                                                                                                                                                                         |
| Primitives | Checkbox                  | Form control.                                                      | Done in 0.9 (`@quartz-headless/primitives/forms`).                                                                                                                                                                                                                                                                                                            |
| Primitives | Switch                    | Form control.                                                      | Done in 0.9 (`@quartz-headless/primitives/forms`).                                                                                                                                                                                                                                                                                                            |
| Primitives | RadioGroup                | Form control.                                                      | Done in 0.9 (`@quartz-headless/primitives/forms`).                                                                                                                                                                                                                                                                                                            |
| Primitives | Toast                     | Feedback primitive.                                                | Announcement/timer contract and route cleanup.                                                                                                                                                                                                                                                                                                                |
| Primitives | Date / DateRange          | Calendar selection and inclusive range control.                    | Local civil date contract, keyboard/RTL, disabled-span validation, Forms and cross-browser proof (0.12).                                                                                                                                                                                                                                                      |
| Primitives | FormField                 | Accessible field composition for native and Quartz controls.       | Stable IDs, dynamic ARIA references, optional Forms state and SSR/hydration proof (verified in 0.17).                                                                                                                                                                                                                                                         |
| Primitives | InputOTP                  | One real input with presentational code slots.                     | Keyboard/paste/IME, completion and optional Forms contract (verified in 0.17; physical IME is manual-pending).                                                                                                                                                                                                                                                |
| Primitives | Autofill                  | Browser autofill transition observation.                           | **V, scoped** (reconciled in 0.25 with `volt-parity.md`): detection pipeline verified in three engines (0.17); **genuine** autofill verified in real Google Chrome only (0.19, `docs/releases/0.19-autofill-verification.md`); genuine Firefox and Safari/WebKit autofill is **unverified**; the human acceptance gate (manual matrix row 14) is **pending**. |
| Primitives | File selection            | Native picker and OS file drop behavior.                           | Native keyboard path, filtering, disabled, directory fallback and three-engine evidence (0.14).                                                                                                                                                                                                                                                               |
| Primitives | Progress / Meter / Avatar | Feedback and value-indicator primitives.                           | Range semantics, image lifecycle, accessible output, three-engine and consumer evidence (0.15).                                                                                                                                                                                                                                                               |

## Volt-required (mandatory for 1.0)

Quartz 1.0 must provide the headless behaviour of every public Volt UI component at the pinned
reference revision (`docs/api/volt-parity.md`, Volt `7c76ef3`). Anything Volt exports is therefore
**not** a free-floating “conditional”: it has an owning milestone and acceptance criteria. Volt-required
areas that already exist in Quartz were conditional before 0.9 and are now mandatory:

| Package    | Area                     | Volt row(s)              | Owning milestone   | Gap summary (see inventory)                                                            |
| ---------- | ------------------------ | ------------------------ | ------------------ | -------------------------------------------------------------------------------------- |
| Primitives | Combobox                 | `combobox`               | 0.10 (done)        | closed in 0.10.0: multiple, IME, stale async guard, Forms, E2E                         |
| Primitives | Select (multiple/groups) | `select`                 | 0.10 (done)        | closed in 0.10.0: multiple, groups/labels/separators, placeholder                      |
| Primitives | Slider                   | `slider`, `range-slider` | 0.11 (done)        | browser pointer capture, decimal step, Forms, RangeSlider                              |
| Primitives | Toggle / ToggleGroup     | `toggle`, `toggle-group` | 0.11 (done)        | Forms, deselection semantics, RTL                                                      |
| Primitives | Sidebar                  | `sidebar`                | 0.13 → 0.17 (done) | closed in 0.17: responsive, focus, scroll lock, collapsed rail, mobile-first hydration |
| Primitives | NavigationMenu           | `navigation-menu`        | 0.13 → 0.17 (done) | pointer, keyboard, overlay composition and accessible flyout proof                     |
| Primitives | Toolbar                  | `toolbar`                | 0.13 → 0.17 (done) | roving focus, mixed controls, dynamic DOM order and RTL proof                          |
| Primitives | Pagination               | `pagination`             | 0.13 → 0.17 (done) | bounded model, boundary focus and accessible current-page proof                        |
| Core       | Splitter                 | `resizable`              | 0.16 (done)        | closed in 0.16.0: pointer E2E, ARIA values, resizing state, RTL                        |

Families Volt needs that Quartz originally did not have (historical list; all are implemented — `volt-parity.md` holds the current per-row classification):
Date/DateRange (0.12), NavigationMenu/Toolbar/Pagination (0.13), InputOTP/Autofill/FileUpload/FormField
(0.14), Progress/Meter/Avatar and Toast content API (0.15), Drawer and Tooltip/Popover arrows (0.16).

## Explicit scope decisions still open (not required by Volt)

Status after milestone 0.27 (2026-12-02): every row below now has an audited implementation, a written contract in its component guide, unit tests and **installed-package evidence in Chromium,
Firefox and WebKit** (strict AOT, SSR, hydration, axe; `consumer/e2e/surface.spec.ts`). This evidence is _additional_: these families are deliberately absent from `volt-parity.md` and
`consumer/evidence-map.json`, so they do not count toward the Volt inventory. The recommendations are engineering input; **no family is accepted, excluded or frozen by this file** — that is the maintainer's decision.
Details, defects and limitations: [0.27 roadmap](../roadmap/0.27-public-surface-hardening.md) §1–§3.

| Package    | Area           | Pre-0.27 default                                                            | 0.27 recommendation (engineering evidence)                                                                                                                                                                                                                                                                    | Remaining before the freeze                                                                                                                                |
| ---------- | -------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core       | Drag and drop  | Keep exported during 0.x; pointer-only, not keyboard accessible.            | **Suitable with a narrowly defined contract**: native HTML DnD _pointer_ infrastructure; keyboard, touch and announcements are consumer-owned (documented, working recipe sharing one `move()`). No redesign needed if that scope is the contract; a keyboard/touch DnD engine would be a separate milestone. | Maintainer accepts the narrow contract (or excludes the family with a migration plan). Physical touch devices and assistive technology are **unverified**. |
| Core       | Virtual scroll | Keep exported during 0.x; fixed-size only, no browser contract yet.         | **Suitable with a narrowly defined contract**: fixed-height virtualization foundation with documented valid ranges, lifecycle and consumer-owned accessibility.                                                                                                                                               | Maintainer accepts the consumer-owned accessibility boundary (unmounted rows, focus, `aria-setsize`).                                                      |
| Primitives | Tree           | Not in Volt. Lazy load, error/retry, template context and selection needed. | **Conditional pending specific evidence**: nested event ownership, tab stop, selection pruning and lazy lifecycle are fixed and verified; the manual screen-reader pass of nested treeitems does not exist yet.                                                                                               | Manual screen-reader evidence (VoiceOver + NVDA/JAWS); decision on single-select deselect-on-activate and `aria-selected="false"` on every row.            |
| Primitives | Navbar         | Not in Volt. Scroll-state and responsive menu contract needed.              | **Conditional pending a specific decision**: responsive, dismissal, focus, scroll-lock and nested-scroller behaviour are fixed and verified; `aria-haspopup="menu"` over-promises for a link disclosure.                                                                                                      | Freeze review of dropping (or documenting) `aria-haspopup="menu"`.                                                                                         |
| Primitives | Stepper        | Not in Volt. Linear mode, validation handoff, dynamic step recovery.        | **Suitable with a narrowly defined contract**: Quartz owns navigation from consumer-supplied completion; recovery never bypasses linear order; validated end-to-end with Angular Forms.                                                                                                                       | Maintainer acceptance; no manual AT row is defined for the `aria-current="step"` pattern yet.                                                              |

An area in this table that is kept must meet the same bar as included areas; one that is dropped
needs a pre-1.0 breaking minor with migration guidance. Public API touched by 0.27: three additive members
(`DraggableDirective.onPress`, `TreeService.tabbableId`, `StepperDirective.hasPanelFor`), 0 BREAKING — see the [spec](../ai/specs/0.27-public-surface-hardening.md) §3. The incidental public member
`AccordionItemDirective.blurredThisTask` is analysed in the roadmap §4; it is unchanged.

**Update after milestone 0.28 (2026-12-02) — history; current positions are in the 0.30 sections below.**

- **Navbar:** the open item above is resolved in code: the trigger no longer sets `aria-haspopup="menu"` (regression-tested; `aria-expanded`/`aria-controls` unchanged). Recommendation: _suitable with a narrow contract_ (link disclosure), with the manual disclosure row still to be executed by a human.
- **Tree:** selection is now an explicit, tested contract and a real 0.16.0 defect was found and fixed (keyboard on a nested node also reached its ancestor). Still _conditional_ on manual screen-reader evidence; the deselect-on-activate and
  `aria-selected="false"` decisions remain the maintainer's.
- **Accidental public API:** [`accidental-public-api.md`](accidental-public-api.md) records, per member, why it is public and a pre-freeze recommendation (remove `blurredThisTask`, which never shipped in a published release; deprecate then remove `TreeNodeComponent.isFirst`; retain or hide the others). **Nothing was removed.**
- **Against published `0.16.0`:** 0 BREAKING, 11 ADDITIVE ([report](../releases/0.17.0-compatibility-report.md)). No family is accepted, excluded or frozen by this file.

## Core foundation record (0.29)

Engineering reconciliation of the included Core areas (2026-12-03). Evidence and responsibilities per area, and every limitation with its class, are in the
[0.29 contract matrix](../roadmap/0.29-core-foundation-contracts.md). "Verified" means unit regressions plus installed-package runs in Chromium, Firefox and WebKit; it is not screen-reader evidence and
**nothing here is accepted or frozen**.

| Area           | Status                                     | SSR / hydration             | Lifecycle                           | Multiple instances               | Open maintainer decision              | Recommendation                        |
| -------------- | ------------------------------------------ | --------------------------- | ----------------------------------- | -------------------------------- | ------------------------------------- | ------------------------------------- |
| Collection     | Implemented and verified                   | no DOM at construction      | timer released on `destroy()`       | independent stores               | none                                  | stable candidate                      |
| Focus          | Implemented and verified                   | no-op without a window      | trap stack, any destroy order       | stack per Document               | none                                  | stable candidate, documented boundary |
| Dismiss        | Implemented and verified (IME: unit only)  | inert without a window      | all listeners released              | stack per Document               | none                                  | stable candidate                      |
| Scroll lock    | Implemented and verified                   | no-op without a window      | reference counted                   | count per Document               | iOS touch behaviour unverified        | stable candidate, documented boundary |
| Overlay        | Implemented and verified                   | creates no server DOM       | frames, observers, container freed  | one container per application    | hidden anchor (QZ-CORE-01)            | stable candidate after the decision   |
| Viewport       | Implemented; multi-window evidence is unit | server size `0`             | listeners released                  | one root service per application | none                                  | stable candidate, documented boundary |
| Directionality | Implemented and verified                   | attribute walk, server-safe | no listeners or observers           | per application                  | none                                  | stable candidate, documented boundary |
| Splitter       | Implemented and verified                   | ARIA values server-render   | capture released on destroy/disable | service per container            | none (modified keys resolved in 0.30) | stable candidate                      |
| Ids            | Implemented and verified                   | stable across requests      | per application                     | collide across apps in one page  | several applications per document     | stable candidate after the decision   |

No engineering defect known to block V1 remains open in these areas. What still blocks 1.0 is listed in the [0.29 acceptance record](../releases/0.29-acceptance.md).

## Non-Volt families: 0.30 recommendations

Evidence base: 0.27 audit ([roadmap](../roadmap/0.27-public-surface-hardening.md) §3), 0.28 contracts, 0.29 Core findings, and `consumer/e2e/surface.spec.ts` (installed packages, strict AOT, SSR, hydration, three engines, axe), rerun in 0.30.
**All five already exist in the published `0.16.0`.** Excluding one is therefore a breaking change for npm users: it needs a CHANGELOG deprecation in a published minor, then a pre-1.0 breaking minor that removes the exports, the `quartz add` registry entry and the docs, with a migration guide naming a replacement (or the `quartz add` source copy). That cost applies to every row below.

| Family         | Engineering recommendation                                                                                            | Evidence available                                                                                              | Human evidence still missing                                        | Suitable for 1.0?       | To exclude (beyond the common steps)                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------ |
| Drag & Drop    | Include as native HTML DnD **pointer** infrastructure. Keyboard, touch and announcements are composed by the consumer | Real pointer-driven native drags in three engines; keyboard-button recipe; lifecycle units                      | Row 19 (accessible alternative); physical touch devices             | Yes, with that boundary | Remove three Core exports; consumers move to a DnD library   |
| Virtual Scroll | Include as **fixed-height** virtualization; accessibility and focus of unmounted rows are the consumer's              | Wheel, imperative scroll, resize, hidden→visible, replace/shrink, observer teardown                             | Row 20 (consumer-owned limitations)                                 | Yes, with that boundary | Remove one directive and its types                           |
| Tree           | Include only after the manual screen-reader pass                                                                      | Nested event ownership, single tab stop, selection pruning, lazy lifecycle, explicit selection contract         | Rows 15–16 with two pairings (VoiceOver and NVDA/JAWS); QZ-SCOPE-06 | Not yet                 | Remove component, service and types; largest consumer impact |
| Navbar         | Include as a **link disclosure**, not an ARIA menu                                                                    | No `aria-haspopup`; dismissal, focus restoration, breakpoint crossing, axe                                      | Row 17                                                              | Yes, pending row 17     | Remove three directives and types                            |
| Stepper        | Include with **linear navigation from consumer-supplied completion**; validation and submission are the consumer's    | Angular Forms handoff, dynamic recovery that never skips linear order, `aria-controls` only for rendered panels | Row 18                                                              | Yes, pending row 18     | Remove six directives and types                              |

These are recommendations. **No family is accepted, excluded or frozen**; the maintainer decides each one.

## V1 decision register

One entry per open or recently closed decision. Statuses: **Resolved by implementation**, **Engineering recommendation**, **Accepted by maintainer**, **Pending human evidence**, **Pending maintainer decision**, **Deferred post-1.0**.
"Maintainer" is the maintainer's own position and stays "Pending" until supplied; nothing here is accepted yet. "Blocks" names the first gate the item holds: `0.17.0` publication, API `freeze`, `beta` or final `1.0`.

| ID          | Area                                  | Status                      | Maintainer                                 | Blocks |
| ----------- | ------------------------------------- | --------------------------- | ------------------------------------------ | ------ |
| QZ-CORE-01  | Hidden overlay anchors                | Pending maintainer decision | Pending                                    | freeze |
| QZ-CORE-02  | iOS scroll locking                    | Pending human evidence      | Pending                                    | 1.0    |
| QZ-CORE-03  | Several Angular applications per page | Pending maintainer decision | Pending                                    | freeze |
| QZ-CORE-04  | Splitter modified keys                | Resolved by implementation  | n/a                                        | —      |
| QZ-CORE-05  | Overlay trigger `aria-haspopup`       | Resolved by implementation  | Pending (freeze review of the ARIA change) | freeze |
| QZ-SCOPE-01 | Drag & Drop in V1                     | Engineering recommendation  | Pending                                    | freeze |
| QZ-SCOPE-02 | Virtual Scroll in V1                  | Engineering recommendation  | Pending                                    | freeze |
| QZ-SCOPE-03 | Tree in V1                            | Pending human evidence      | Pending                                    | freeze |
| QZ-SCOPE-04 | Navbar in V1                          | Engineering recommendation  | Pending                                    | freeze |
| QZ-SCOPE-05 | Stepper in V1                         | Engineering recommendation  | Pending                                    | freeze |
| QZ-SCOPE-06 | Tree selection semantics              | Pending maintainer decision | Pending                                    | freeze |
| QZ-API-01   | Unpublished implementation members    | Resolved by implementation  | n/a                                        | —      |
| QZ-API-02   | `TreeNodeComponent.isFirst`           | Engineering recommendation  | Pending                                    | 1.0    |
| QZ-API-03   | `AccordionItemDirective.hasFocus`     | Engineering recommendation  | Pending                                    | freeze |
| QZ-API-04   | Deprecation and breaking policy       | Pending maintainer decision | Pending                                    | freeze |
| QZ-API-05   | API freeze declaration                | Pending maintainer decision | Pending                                    | beta   |
| QZ-REL-01   | Approve `0.17.0` (replaces `0.16.1`)  | Pending maintainer decision | Pending                                    | 0.17.0 |
| QZ-REL-02   | Manual screen-reader matrix           | Pending human evidence      | Pending                                    | 0.17.0 |
| QZ-REL-03   | Genuine Firefox/Safari Autofill       | Pending human evidence      | Pending                                    | 0.17.0 |
| QZ-REL-04   | `npm-release` environment, ruleset    | Environment done (0.32)     | Ruleset and Trusted Publisher pending      | 0.17.0 |
| QZ-REL-05   | Two independent integrations          | Pending human evidence      | Pending                                    | 1.0    |
| QZ-REL-06   | Five-round RC stability run           | Pending human evidence      | n/a                                        | 1.0    |
| QZ-LATER-01 | Features outside V1                   | Deferred post-1.0           | Pending                                    | —      |

### Core

**QZ-CORE-01 — Hidden overlay anchors.**

0.35 retains this boundary and tracks disconnection of the anchor and consumer portal while open.

- _Current behaviour:_ a removed anchor closes the overlay; a hidden, still connected one does not. In every case below it stays open with `aria-expanded="true"`.
- _Evidence (0.30 probe of the demo build, identical in Chromium, Firefox and WebKit; one-off, not a committed test, so it does not pin the behaviour):_ `display: none` and `display: contents` anchors have no box and the overlay moves to the viewport corner (8,8); a `visibility: hidden` anchor keeps its box and the overlay does not move; a zero-size but laid-out anchor is still positioned from its location. Virtual anchors are coordinates and cannot be hidden.
- _Consumer impact:_ an overlay can be left at the viewport corner after a CSS-driven hide (responsive layouts, tabs that hide instead of removing).
- _Accessibility:_ the popup stays open, focusable and reported as expanded while its trigger is not visible.
- _Recommendation:_ keep the documented boundary for V1: the owner closes the overlay when it hides the anchor. No unambiguous automatic rule exists: zero size is legitimate for point-like anchors, `display: contents` also has no box, `visibility: hidden` keeps geometry, and virtual anchors have no element. A later opt-in needs a demonstrated consumer case.
- _Action:_ accept the boundary, or specify which hidden states must close.

**QZ-CORE-02 — iOS scroll locking.**

- _Current behaviour:_ the lock sets `overflow: hidden` on `body` and restores the exact inline styles.
- _Evidence:_ nesting and restoration in three desktop engines, including WebKit; **no physical iOS device**. Desktop WebKit does not reproduce iOS touch scrolling.
- _Consumer impact / accessibility:_ the page behind a modal may scroll on touch. Focus containment and `inert` isolation do not depend on the lock.
- _Recommendation:_ record as unverified; do not ship a workaround that cannot be tested.
- _Action (human):_ on a physical iPhone/iPad open a Dialog and a Drawer on a long page, drag the backdrop and the panel, record whether the page behind moves; then accept the boundary or file a defect.

**QZ-CORE-03 — Several Angular applications in one document.**

- _Current behaviour:_ `QzIdGenerator` and the overlay container are per application; two applications in one page both generate `qz-…-1`.
- _Evidence:_ the 0.29 id contract and its unit tests; SSR determinism and hydration are verified for one application per document. No consumer has reported needing more.
- _Consumer impact / accessibility:_ duplicate ids can point `aria-controls`/`aria-labelledby` at the other application's element.
- _Recommendation:_ document one application per document as the V1 boundary (done in the Overlay guide's limits). If it must be supported, Angular's existing `APP_ID` is the candidate namespace: deterministic across server and client, no new Quartz input or provider. It is **not** implemented.
- _Action:_ accept the boundary or require support.

**QZ-CORE-04 — Splitter modified keys.** _Was:_ Arrow/Home/End were consumed with any modifier. _Now:_ only unmodified keys are handled; Alt, Ctrl, Meta and Shift combinations pass through. _Evidence:_ `splitter-keyboard.spec.ts`, `consumer/e2e/core-contracts.spec.ts`. _Consumer impact:_ a shortcut or test that relied on a modified key moving the separator. _Action:_ none; listed in the migration guide.

**QZ-CORE-05 — Overlay trigger popup semantics.** _Was:_ always `aria-haspopup="true"`. _Now:_ none; consumer values are preserved and no `aria-controls` or role is fabricated. _Evidence:_ `overlay-trigger.directive.spec.ts`, installed-package ARIA and SSR specs, the upgrade scenario on published `0.16.0`. _Consumer impact:_ observable ARIA change against `0.16.0`. _Action:_ include in the freeze review.

### Non-Volt scope

**QZ-SCOPE-01 to 05** — behaviour, evidence, recommendation, remaining human evidence and exclusion cost are the table [above](#non-volt-families-030-recommendations). _Action:_ accept or exclude each family.

**QZ-SCOPE-06 — Tree selection semantics.** _Current:_ activating a selected node deselects it, also in single-select; every row carries `aria-selected`, including `false`. _Evidence:_ `tree.selection-contract.spec.ts`. _Recommendation:_ keep and re-check against the row 15 screen-reader observations. _Action:_ decide before the freeze.

### Public API

- **QZ-API-01** — four unpublished members removed in 0.30 ([record](accidental-public-api.md)). No action.
- **QZ-API-02** — `isFirst` exists in `0.16.0` and is deprecated in the candidate. _Recommendation:_ publish `0.17.0` with the deprecation, remove it in a later `0.x` minor before 1.0. _Action:_ approve.
- **QZ-API-03** — `hasFocus` exists in `0.16.0` and is read by the sibling accordion. _Recommendation:_ retain; changing it buys nothing a consumer can observe. _Action:_ approve or schedule a deprecation.
- **QZ-API-04** — [`FREEZE_POLICY.md`](FREEZE_POLICY.md) proposes the policy; approve or amend.
- **QZ-API-05** — conditions in `FREEZE_POLICY.md`; includes one published version from validated artifacts.

### Release

- **QZ-REL-01/04** — [`0.17.0-acceptance.md`](../releases/0.17.0-acceptance.md); `RELEASE_RUNBOOK.md` §0.1. Maintainer-only.
- **QZ-REL-02/03** — rows 1–13 and 15–20, and row 14; execute, or waive through the authorized process. Evidence binds to the exact candidate tarballs.
- **QZ-REL-05/06** — [1.0 validation](../roadmap/1.0-validation.md).
- **QZ-LATER-01** — scrollbar-width compensation, splitter collapse and more panels, keyboard/touch DnD engine, variable-height virtualization.

## Migration stance

- No export is removed by this phase.
- Any conditional area that is excluded from v1 gets a pre-1.0 breaking minor with changelog and
  replacement guidance.
- Conditional areas can remain in 0.x as experimental source, but they cannot be presented as part
  of the stable 1.0 package root without meeting the same tests as included areas.
- Core and Primitives stay lockstep versioned. Primitives must peer on the matching compatible Core
  range for every release candidate.

### 0.36 contract decisions

Virtual Select uses listbox focus and a mounted active descendant. Virtual Combobox retains
input focus and commits only through the current mounted logical record. The virtual contracts
cover fixed-height, supplied option sets. Grouped windows and unloaded remote pages require
separate decisions. Toast retention is opt-in per position. Accept these contracts for V1 only
after review of the installed fixture and the outstanding manual evidence.
