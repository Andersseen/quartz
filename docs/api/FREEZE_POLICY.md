# API freeze policy

Status: **freeze candidate, not frozen.** Formal acceptance belongs to the maintainer. Nothing in this repository marks the API frozen until the
conditions in [Freeze conditions](#freeze-conditions) are all evidenced and the maintainer records the decision (below).

## What the freeze covers

The boundary is wider than TypeScript. A change is **compatibility-breaking** if it can make a valid consumer fail to compile, render or behave:

| Surface                                                                                              | Machine-checked by                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Export names and kinds, per entry point                                                              | `scripts/api-guard.js` ↔ `docs/api/snapshots/*.json`                                                                                                           |
| Directive/component selectors and `exportAs`                                                         | same (read from the compiled `ɵdir`/`ɵcmp` declarations)                                                                                                       |
| Inputs, models, outputs (names, aliases, required)                                                   | same                                                                                                                                                           |
| Public method/property/function signatures, interfaces, type aliases                                 | same                                                                                                                                                           |
| Documented `DEFAULT_*` values                                                                        | same (values read from the built ESM)                                                                                                                          |
| Secondary entry point `…/primitives/forms` exports                                                   | same (own snapshot); main entry must not import `@angular/forms` (`verify:build`)                                                                              |
| Peer ranges, `sideEffects`, `exports` map, shipped files                                             | `scripts/release/artifacts.mjs` (run on the packed tarballs)                                                                                                   |
| Keyboard behavior, focus restoration, ARIA contracts, documented DOM structure and `data-qz-*` hooks | unit tests, `e2e/`, `consumer/e2e/` (three browsers, axe) — **not** covered by the snapshot, so a change here needs a freeze review even if the guard is green |

`docs/api/API_INVENTORY.md` is the generated, human-readable projection of the snapshots; there is no second export registry.

Union members in API type strings are sorted by the API guard using a locale-independent code-unit
ordering. This removes checker iteration order from snapshots while retaining each member and its
rendered type. Normalization applies recursively inside generic arguments, signatures and object
properties; it does not reorder overload signatures, tuple elements or object members. Snapshot
updates still fail closed and must be reviewed. The 0.16.0 published-package baseline was rechecked
for milestone 0.23: zero breaking changes and two additions (`QzIdGenerator` and
`AccordionItemDirective.blurredThisTask`). The latter remains an exported public member pending the
maintainer's freeze decision; marking it private would be a source compatibility change and needs a
planned deprecation or breaking release decision.

## Allowed after the freeze (no review beyond normal PR)

- Compatible bug fixes that keep the documented contracts.
- Documentation.
- Internal refactors with test coverage; performance improvements.
- Accessibility corrections that preserve existing contracts.
- **Additive** API (new export, new optional input/output) during `beta`/`rc` only with the snapshot updated in the same PR and a CHANGELOG entry; the guard
  labels such changes `ADDITIVE`.

## Requires freeze review (maintainer sign-off recorded in the PR)

- Any `BREAKING` entry from the guard: removed export, changed signature/selector/alias/default.
- Changed focus semantics, keyboard behavior, ARIA contract, documented DOM structure or public data attributes.
- Removed exported symbols; changed peer ranges (Angular, Core companion, Forms optionality).
- A change to the packaging contract (`exports`, `sideEffects`, dependencies).

A breaking change is never released as a patch. `node scripts/api-guard.js --update` must be run deliberately and the snapshot diff reviewed; use
`node scripts/api-guard.js --baseline <dir-with-last-release-snapshots>` to compare a branch against the snapshots of the last published release.

## Freeze conditions

1. The previous minor's acceptance gates are closed or explicitly waived in writing by the maintainer (0.17: manual screen-reader review and genuine
   browser Autofill evidence were still open when this was written).
2. The release rehearsal and artifact-integrity suites pass and the guarded workflow has published at least one version from validated artifacts.
3. The full consumer matrix (Angular 21.2 minimum, 21.2 current, 22; Chromium, Firefox, WebKit; SSR; hydration; axe) is green on the candidate commit.
4. Inventory, migration guide and docs are generated/verified from that commit.

## Freeze candidate record

| Field                   | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Candidate commit        | `6e00da25b70df51fe6f7e1d2ec0c9b83ea70f522` (merge of PR #51, `origin/main` on 2026-10-31). 0.19 changes no public API, so the snapshots below also describe the 0.19 branch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Date                    | 2026-10-31                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Snapshot hash (sha256)  | `core.json` `1186c286694a10920aaec6b55726019676bb267926ccaeec06a7c6480d2f6546` · `primitives.json` `5132f1a1520883c1784ba77a3c276f2ea6d5c02846e410e7f88b853422a8ff3a` · `primitives-forms.json` `c9b9cbc61d6980506ad5250ba16682fb3b38cc91782a980866c1eaa0a5385e24`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Compared against        | the **published** npm `0.16.0` tarballs (gitHead `07783ee`), snapshotted with the current guard: **0 BREAKING, 2 ADDITIVE** — `QzIdGenerator` (Core) and the public member `AccordionItemDirective.blurredThisTask` (Primitives; an internal-looking flag read by `AccordionDirective`, so the maintainer should decide whether it stays public before freezing). The Forms entry point is unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 0.25 additions          | 0.25 (PR #63, merged into `main` as `7668388`; not released) adds, against the committed snapshots, **0 BREAKING, 6 ADDITIVE** in Primitives: `ComboboxStatusDirective` (`[qzComboboxStatus]`), `ComboboxDirective.optionCount`, `FormFieldDirective.showInvalid`, `ToastOptions.closeLabel`, `Toast.closeLabel`, `DEFAULT_TOAST_OPTIONS.closeLabel`. Core and Forms are unchanged. Each is justified in `docs/ai/specs/0.25-accessibility-contracts.md`; the maintainer's freeze review should include them. Behavioural changes without an API change: FormField `aria-invalid` timing with Forms state and part ownership by the nearest field; Toast live region moved to `.qz-toast__body`                                                                                                                                              |
| 0.28 (candidate 0.17.0) | Against the **published** npm `0.16.0` tarballs: **0 BREAKING, 11 ADDITIVE** (the union of the 0.16.1 candidate, 0.25 and 0.27 additions above), each classified in `docs/releases/0.17.0-compatibility-report.md`. 0.28 itself adds **no** public member and removes none; it deprecates `AccordionItemDirective.blurredThisTask` and records the implementation-facing members in `docs/api/accidental-public-api.md`. **No freeze decision is made by 0.28.**                                                                                                                                                                                                                                                                                                                                                                             |
| 0.27 additions          | 0.27 (branch, not merged at the time of writing) adds, against the committed snapshots, **0 BREAKING, 3 ADDITIVE**: `DraggableDirective.onPress` (Core), `TreeService.tabbableId`, `StepperDirective.hasPanelFor` (Primitives), each justified in `docs/ai/specs/0.27-public-surface-hardening.md` §3. Snapshots after 0.27: `core.json` `9884c3f049a5708f7b77980652aa39f3c35e7c995b33c781a2e4dd7965af1eb9` · `primitives.json` `e20dff5620bb7d67dbf1adae5b3b36ff2a429d26c001f833668cb990d99d226e` · `primitives-forms.json` unchanged. Behavioural changes without API change (Tree event ownership/tab stop, Drag & Drop lifecycle, Virtual Scroll clamping, Navbar/Stepper `aria-controls`, Stepper recovery) are listed in the CHANGELOG and need the freeze review. Scope recommendations for the five non-Volt families: `v1-scope.md` |
| Current snapshots       | `main` `7668388d40c0507311c2d5031ab6e25973248686` (0.25 merged; unchanged by 0.26, which adds no API): `core.json` `dc4cca3b1580bf1a9b9657dc2435bf5ba25ca6bb4c915c02bb2495776d04eae6` · `primitives.json` `aa59f3e5d358ee24d8f5981419f4900de31a8768030af71f9bb41e6c57017404` · `primitives-forms.json` `98cf175818b5a04ee8d8f7f2afceee542eeb1680b1061f6379d504b10f0bf98e`. The 2026-10-31 hashes above describe the 0.19 candidate and are kept as history (the 0.23 union canonicalization and the 0.25 additions changed the files since). The freeze review should use these current snapshots                                                                                                                                                                                                                                            |
| Maintainer decision     | **PENDING** — no maintainer freeze decision has been supplied; freeze conditions 1 and 2 are still open (see `docs/releases/0.19-acceptance.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Deprecation and breaking-change policy (proposed — pending maintainer approval)

- A deprecation is announced in the CHANGELOG and the docs for at least one minor release before removal while the major is `0.x`, and for at least one
  minor release after 1.0 before removal in the next major. Deprecated API keeps working and keeps its tests.
- Breaking changes are made only in `0.x` minors (before 1.0) or majors (after 1.0), each with a migration note under `src/content/docs/migration/`.
- Angular support follows the declared peer range; dropping an Angular major is a breaking change.
