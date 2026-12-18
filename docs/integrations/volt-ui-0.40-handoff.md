# Volt UI handoff — Quartz 0.40 (intended npm 0.20.0)

For the Volt UI maintainers. Read-only inputs: the [0.39 handoff](volt-ui-0.39-handoff.md) (§5 backlog, row 1 "`showDelay`, `hideDelay`" and `triggers`, P1) and Volt's Plan 27 record. Volt UI was not modified and its repository was not available to this milestone: nothing below was run against Volt's own contract suites. Quartz remains an experimental backend in Volt.

**Publication status.** npm serves `0.19.0` (published through the guarded workflow). `0.20.0` is a **candidate**, not published; evaluate with the verified candidate tarballs (`pnpm release:candidate`, see the [version reference](../../src/content/docs/reference/versions.md)). Nothing here is installable from npm until it is published.

## 1. New public API (all additive; 0 BREAKING against the real 0.19.0 packages)

| Quartz API                                                                                                  | Volt input it can back                         |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `qzPopoverTrigger [showDelay] [hideDelay]` (ms, 0)                                                          | popover `showDelay`, `hideDelay`               |
| `qzMenuTrigger [triggers]` (`'click' \| 'hover' \| 'focus'`, array or `"hover focus"`; default `['click']`) | dropdown-menu `triggers`                       |
| `qzMenuTrigger [showDelay] [hideDelay]` (ms, 0)                                                             | dropdown-menu `showDelay`, `hideDelay`         |
| `MenuTriggerDirective.openWithoutFocus()`                                                                   | programmatic open that keeps focus where it is |
| `MenuTriggerMode`, `MenuTriggers`, `DEFAULT_MENU_TRIGGERS`                                                  | types / default                                |

Semantics (full tables in the Menu and Popover docs pages): delays apply to click, hover and focus activation; arrows, programmatic `open()`/`close()`, Escape, outside press, selection, disable and destroy are immediate. Invalid delays count as 0. Hover is mouse/pen only; touch taps are clicks. Hover/focus open without moving focus; Arrow Down/Up on the trigger then enter the menu. Pointer exits keep a 100 ms floor so the pointer can cross to the portaled panel, and focus inside the menu holds it open in every mode. A click confirms a hover/focus-opened menu. Escape drops hover/focus intent, so it is not reopened by the pointer or focus still there.

## 2. Recommended integration

```html
<button
  qzMenuTrigger
  [menu]="menu"
  [triggers]="triggers()"
  [showDelay]="showDelay()"
  [hideDelay]="hideDelay()"
>
  …
</button>
<button qzPopoverTrigger [popover]="tpl" [showDelay]="showDelay()" [hideDelay]="hideDelay()">
  …
</button>
```

Pass Volt's `triggers` array straight through (`'click' | 'hover' | 'focus'` is the same vocabulary). Keep Volt's defaults (`['click']`, 0 ms) mapped to Quartz's, which are identical.

## 3. Workarounds eligible for removal (after Volt re-runs its own suites on the published 0.20.0)

| Consumer-side workaround                                                       | Verdict                                                                                    |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Timers around popover/menu open and close for `showDelay`/`hideDelay`          | **Removable** (generation-guarded, cancelled by Escape, outside press, disable, destroy).  |
| Pointer/focus listeners that open a dropdown-menu on hover or focus            | **Removable**: `triggers`. Includes trigger→panel crossing, submenus, and keyboard access. |
| Guarding against close-then-reopen when the trigger of an open menu is pressed | **Removable**: fixed in 0.20 (the trigger is no longer an "outside" press).                |
| Code that stops a hover menu reopening after Escape                            | **Removable**: Escape drops intent.                                                        |

## 4. Adapters that must remain

- Tooltip and Navigation Menu delays are unchanged (their own scheduling and pointer-grace contracts); keep Volt's mapping for them.
- Cooldown between sibling triggers, `context` exposure, tooltip `position`/virtual anchors and `trackPosition`: **not in 0.40** (see §6).
- Volt-side defaults, naming and any "pointer-only" hover behaviour Volt may have: Quartz hover is never the only path (keyboard and touch always work), so a Volt contract that asserts hover-only activation will differ by design.
- Everything listed "must remain" in the 0.39 handoff §4 (Combobox value kept while text diverges, `closed` forwarding, Enter/Space via `(selected)`).

## 5. Migration

```html
<!-- before (0.19): consumer timers + listeners -->
<button qzMenuTrigger [menu]="m" (pointerenter)="armOpen()" (pointerleave)="armClose()">
  Edit
</button>
<!-- after (0.20) -->
<button qzMenuTrigger [menu]="m" triggers="hover" [showDelay]="120" [hideDelay]="150">Edit</button>
```

No migration is required for existing code: the upgrade harness runs the application built for 0.19.0 on the 0.20.0 tarballs with zero edits.

## 6. Remaining limitations

- Keyboard clicks (Enter/Space) follow `showDelay` because they are clicks; the arrow keys never wait.
- `qzMenuTrigger`'s `focus` mode opens on any focus, including focus returned by the application; Quartz's own focus restoration is excluded.
- Escape on a hover-opened menu whose focus is elsewhere is handled at the document in bubble phase: a Dialog's own capture-phase Escape handling runs first, so inside a modal Dialog Escape may close the Dialog and the menu together.
- WebKit was not run on the authoring host; hosted CI covers it. Manual screen-reader and Autofill gates for 0.20.0 are pending (not waived, not carried over from 0.19.0).
- Deferred to the next milestone: cross-trigger cooldown, `context`, tooltip virtual anchors, moving-anchor tracking.
