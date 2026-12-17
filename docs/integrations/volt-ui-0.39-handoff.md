# Volt UI handoff — Quartz 0.39 (intended npm 0.19.0)

For the Volt UI maintainers. Read-only inputs: Volt `main` `docs/headless-backends.md` ("Upstream limitations found by the parity harness"), `packages/volt/src/lib/quartz/migration-inventory.json`, `contract-exceptions.json`, Plans 23 and 24. Volt UI was not modified.

**Publication status.** npm serves `0.17.0`. `0.18.0` is an unpublished candidate on Quartz `main`; this work (`feat/quartz-0.39-consumer-interaction-contracts`) targets `0.19.0` and is pending maintainer sequencing. Nothing below is installable from npm until `0.19.0` is published; evaluate it with the verified candidate tarballs (`pnpm release:candidate`, see the [version reference](../../src/content/docs/reference/versions.md)).

## 1. The eight upstream findings

None was resolved in the 0.17.0 baseline (all eight reproduced on the baseline; the first column links the Quartz regression test that failed before the fix and passes now).

| #   | Volt finding                                           | Status in 0.39                                                               | Evidence                                                                    |
| --- | ------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1   | Combobox popup anchored to the input, not the field    | **Resolved** (additive): `qzComboboxAnchor` / `overlayAnchor`                | `combobox.anchor.spec.ts`, consumer `interactions.spec.ts` (real geometry)  |
| 2   | Clearing the selection by typing rewrites the input    | **Resolved**: text and caret kept; root cause below                          | `combobox.query-lifecycle.spec.ts` (6 tests, 5 failed before)               |
| 3   | Submenu linked through the declaring injector          | **Resolved**: parent assigned at runtime by the opening item                 | `menu.hierarchy.spec.ts` (3 failed before)                                  |
| 4   | Tooltip wraps before it is placed                      | **Resolved for the reproducible cause**; see §4                              | Chromium/Firefox probe (58×42 → 101×26), `overlay-lifecycle.spec.ts`        |
| 5   | `MenuItemDirective` calls `stopPropagation()` on click | **Not a defect: intentional contract**, pinned by a test, unchanged          | `menu.hierarchy.spec.ts` "item clicks act on the item"                      |
| 6   | Trigger destroyed while open emits `closed`            | **Not a defect: intentional contract** (one `closed` per transition), pinned | `menu.hierarchy.spec.ts` "event contracts"                                  |
| 7   | First item focused again one frame after opening       | **Resolved**: the deferred focus yields to any newer interaction             | `menu.hierarchy.spec.ts` (3 failed before)                                  |
| 8   | Select forgets its projected list after closing        | **Resolved**: registration survives closing, released only by the listbox    | `select.lifecycle.spec.ts` (4 failed before); virtualized select in a modal |

## 2. Root causes

1. Anchor: the overlay was always created against the `<input>`; nothing else could name a geometry.
2. Query: `clearSelectedValueIfInputDiverged` set `value` to `null` between `internalValueSync.set(true/false)`, but the `value` effect runs later, after the flag was reset, so it saw a user-looking change and wrote the (empty) label over the text. Fixed by recording the value the directive itself committed and consuming it in the effect.
3. Submenu: `MenuService` read its parent only through `inject(MenuService, { skipSelf })`, which follows the template **declaration**. The item that opens the submenu now calls `adoptParent`.
4. Tooltip: Quartz's overlay container is 0×0. When an ancestor makes it the containing block of the fixed wrapper (`transform`, `contain`, `filter`), shrink-to-fit width collapses to min-content before the surface is placed. The wrapper is now `width: max-content; max-width: 100vw`.
   5/6. Deliberate: the item acts on its own element; a destroyed open menu is a real transition.
5. Menu: `focusFirst` ran again from `requestAnimationFrame` unconditionally.
6. Select: `closePopup` set `listboxElement = null`; only a newly constructed `qzSelectListbox` set it again.

## 3. New public API (all additive; 0 BREAKING)

`ComboboxAnchorDirective` (`[qzComboboxAnchor]`), `ComboboxDirective.overlayAnchor`, and four adapter hooks used by the directives themselves (`ComboboxDirective.setAnchorElement`, `SelectDirective.releaseListboxElement`, `MenuService.adoptParent`, `MenuService.interactionEpoch`). Volt should only use the first two.

Behavioural changes (also in the [version reference](../../src/content/docs/reference/versions.md)): editing a selected Combobox label no longer rewrites the input; Select keeps its listbox across openings; sibling-declared submenus close the whole tree; the opening-frame key press is kept; the overlay wrapper measures by content.

## 4. Workaround status

Removal is **eligible**, not done: Volt must re-run its own contract and differential suites on the published release before deleting anything.

| Volt workaround                                                                 | Verdict                                                                                                                                                                                   |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Measure the field and shift the Combobox popup (#1)                             | **Removable**: put `qzComboboxAnchor` on the field wrapper. Verified: width, edge, RTL, dynamic size, portal container.                                                                   |
| Restore typed text and caret after the selection clears (#2)                    | **Removable**: verified at the end, in the middle, with Backspace, with object values and custom `displayWith`.                                                                           |
| Keep the Combobox value while the typed text differs from the label             | **Must remain.** Quartz still drops a single selection once the text diverges (documented, `valueChangeCommitted(null)` once). Not a defect.                                              |
| `submenu-close.ts` (register panel, close the root from a submenu item) (#3)    | **Removable** for sibling-declared and nested templates (3 levels verified in jsdom and in Chromium/Firefox through installed tarballs).                                                  |
| Hand the listbox element back on `opened` in `VoltSelectContent` (#8)           | **Removable**: the persistent-list case is covered (3 openings, rapid toggling, selection, recreated list). Nothing to re-register.                                                       |
| Opening-frame key supersession (#7), "no workaround"                            | Nothing to remove; verified ArrowDown/ArrowUp/Home/End/Enter and pointer-to-keyboard in the opening frame.                                                                                |
| `w-max` on the tooltip surface (#4)                                             | **Keep until you re-measure.** It is only redundant where the overlay container is the containing block. If Volt's wrapping had another cause (a `max-width`, an inline width), it stays. |
| Forward `closed` only while the trigger is connected (#6)                       | **Must remain** (intentional Quartz contract).                                                                                                                                            |
| Enter/Space on a menu item firing a DOM `click` (#5 context)                    | **Must remain**: Quartz activates through `(selected)`; item clicks do not bubble past the item.                                                                                          |
| Tooltip/popover/menu delays, trigger modes, cooldown, trackPosition, `position` | **Must remain** (see §5).                                                                                                                                                                 |

Remaining limitation: the first frame of an overlay is positioned one animation frame after mounting; it is invisible (`opacity: 0` until positioned), so no movement is visible. This is not changed. It is "classified, not fixed".

## 5. The 18 omitted inputs, classified (backlog)

Categories: (1) genuine missing capability, (2) consumer presentation responsibility, (3) existing Quartz alternative, (4) redundant or obsolete, (5) candidate for deliberate migration/deprecation, (6) deferred, needs its own design. None was implemented: none is required to complete this milestone's contracts.

| Input (family)                                    | Category | Notes and alternative                                                                                                         | Priority |
| ------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| `showDelay`, `hideDelay` (popover, dropdown-menu) | 1 + 6    | One "intent scheduler" shared with hover/focus triggers. Navigation Menu and Tooltip already have delays.                     | P1       |
| `triggers` (dropdown-menu: click, hover, focus)   | 6        | Needs an accessible hover-menu design (pointer-only is not accessible); do together with the delays.                          | P1       |
| `cooldown` (navigation-menu trigger, tooltip)     | 1        | A short window in which a sibling skips `showDelay`; small and self-contained once the scheduler exists.                      | P2       |
| `context` (popover, dropdown-menu)                | 1        | Core's `OverlayConfig.context` exists; the triggers do not expose it. Alternative: close over the component.                  | P2       |
| `position` (tooltip)                              | 1        | Core has `OverlayVirtualAnchor` / `setVirtualAnchor`; the tooltip does not expose it. Needed for cursor/chart tooltips.       | P2       |
| `trackPosition` (popover, tooltip)                | 3 → 1    | Size, scroll and resize are followed; a moving anchor needs `OverlayRef.updatePosition()`. A rAF-tracking option is possible. | P3       |
| `scrollToOption`, `allOptions` (combobox)         | 3 + 4    | Replaced by `virtualSelection` (0.17.0); Volt already declares `[virtual]`.                                                   | none     |
| `showOnOverflow` (tooltip)                        | 2        | Bind `tooltipDisabled` from the application's own truncation measurement.                                                     | none     |
| `useTextContent` (tooltip)                        | 4        | Pass the content explicitly.                                                                                                  | none     |
| `cooldown` (popover)                              | 4 / 5    | Volt's own inventory already says "remove the binding".                                                                       | none     |

Recommended order: (1) delays + trigger modes with accessibility review; (2) cooldown, `context`, tooltip `position`; (3) `trackPosition`. Also on the roadmap: a Volt-side re-run of the two-engine contracts against the candidate tarballs, and the Combobox `qzComboboxAnchor` adoption.
