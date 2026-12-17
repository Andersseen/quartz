---
title: Upgrading to 0.19
description: What changes in the 0.19 development line (engineering milestone 0.39) - additive API and the observable behaviour changes to check in Combobox, Select, Menu and Overlay.
group: Migration
order: 952
---

The 0.19 candidate has **no breaking API change**: the API guard reports 0 BREAKING and 7 ADDITIVE changes against the published 0.17.0 baseline. Core and Primitives still move together.

> [!IMPORTANT]
> **Unreleased: 0.19.0 development only.** Nothing here is on npm. The latest published version is `0.17.0`; the never-published `0.18.0` candidate is superseded. Evaluate with the verified candidate tarballs described on [Versions and availability](/docs/reference/versions#evaluating-the-candidate).

## Accessibility changes since 0.17

- Tooltips support wrapped keyboard triggers and hoverable content; focus-opened tooltips follow their trigger on scroll.
- Combobox triggers use their visible text by default. Label icon-only triggers explicitly.
- Actionable toasts persist unless a duration is supplied.
- Splitter handles support Enter and double-click collapse or restore.

## Added

| API                                                    | Use                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `qzComboboxAnchor` / `ComboboxDirective.overlayAnchor` | Anchor and size the Combobox popup from a wrapping field instead of the input. |

Delete any code that measures the field and shifts the popup, then put `qzComboboxAnchor` on the wrapper.

## Behaviour to check

| Area                               | Before                                                                                      | Now                                                                                          | Action                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Combobox editing a selected label  | The input is rewritten to the empty label and the caret moves.                              | Typed text and caret are kept; the selection is dropped once (`valueChangeCommitted(null)`). | Remove code that restores the typed text and caret.              |
| Select with a projected list       | After the first closing a virtualized list is not focused again; Escape reaches the Dialog. | The listbox registration survives closing.                                                   | Remove code that hands the list element back on `opened`.        |
| Menu submenu in a sibling template | Choosing its item closes only the submenu.                                                  | The whole tree closes; Escape closes one level.                                              | Remove code that registers the submenu panel with the root menu. |
| Menu key in the opening frame      | Superseded by a later focus of the first item.                                              | Kept.                                                                                        | None.                                                            |
| Overlay wrapper                    | Shrink-to-fit in its containing block; text can wrap when the 0×0 container is that block.  | `width: max-content; max-width: 100vw`.                                                      | A `w-max` class kept only to avoid that wrapping can be removed. |

Unchanged on purpose: Combobox drops a single selection once the text stops matching its label; menu items do not let a click bubble past the item; `closed` is emitted once when an open menu's trigger is destroyed.
