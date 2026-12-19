---
title: Upgrading to 0.20
description: What changes in the 0.20 development line (engineering milestone 0.40) - additive Popover and Menu delays and Menu activation modes, plus three small Menu behaviour fixes to check.
group: Migration
order: 953
---

The 0.20 candidate has **no breaking API change**: the API guard reports 0 BREAKING changes against the real published 0.19.0 packages (baseline `docs/api/baselines/0.19.0`). Core and Primitives still move together. The application built for 0.19.0 compiles and passes its suite unchanged on the 0.20 tarballs (`pnpm verify:consumer:upgrade`), so this release has no migration steps.

> [!IMPORTANT]
> **Unreleased: 0.20.0 development only.** Nothing here is on npm. The latest published version is `0.19.0`. Evaluate with the verified candidate tarballs described on [Versions and availability](/docs/reference/versions#evaluating-the-candidate).

## Added

| API                                                        | Use                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `[showDelay]` / `[hideDelay]` on `qzPopoverTrigger`        | Delay the click (or keyboard) activation that opens or closes a Popover. Default `0`.       |
| `[triggers]` on `qzMenuTrigger`                            | `'click'` (default), `'hover'`, `'focus'` or a combination. Keyboard and touch always work. |
| `[showDelay]` / `[hideDelay]` on `qzMenuTrigger`           | Delay click, hover and focus activation. Default `0`.                                       |
| `MenuTriggerDirective.open({ focus: 'none' })`             | Open without moving focus (what hover and focus intent use).                                |
| `MenuTriggerMode`, `MenuTriggers`, `DEFAULT_MENU_TRIGGERS` | Types and the default for the inputs above.                                                 |

### Before and after

```html
<!-- 0.19: consumer-side timers and pointer listeners around a click-only menu -->
<button qzMenuTrigger [menu]="menu" (pointerenter)="openLater()" (pointerleave)="closeLater()">
  Edit
</button>

<!-- 0.20: native -->
<button qzMenuTrigger [menu]="menu" triggers="hover" [showDelay]="120" [hideDelay]="150">
  Edit
</button>
```

Every default is unchanged: a menu without `triggers` is click-activated, and both delays are `0` (synchronous).

## Behaviour to check

| Area                                               | Before (0.19.0)                                                                  | Now                                                      | Action                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| Pressing the trigger of an open menu               | The press closed the menu as an "outside press", then the click opened it again. | The trigger is not outside: pressing it closes the menu. | Remove code that guards against the close-then-reopen. |
| ArrowDown / ArrowUp on the trigger of an open menu | Did nothing.                                                                     | Moves focus into the open menu.                          | None.                                                  |
| Escape on a focused menu trigger                   | Did nothing.                                                                     | Closes an open menu or cancels a delayed open.           | None.                                                  |

## Not in 0.20

Cross-trigger cooldown, template context exposure on the triggers, tooltip virtual anchors and continuous moving-anchor tracking are deferred. Tooltip and Navigation Menu are unchanged and keep their own scheduling.
