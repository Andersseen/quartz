---
title: Menu
description: 'Accessible dropdown menus with roving tabindex, type-ahead, nested submenus, checkable items, radio groups, RTL-aware submenu keys and outside dismissal.'
group: Primitives
order: 100
---

> **Differs in the published 0.21.0.** There, removing the focused item sends the focus to the page. In the 0.22.0 candidate it moves to the nearest item.

## At a glance

- **Keyboard Complete** — Arrows, Home, End, type-ahead, Escape and Tab
- **Nested** — Submenus compose through Overlay and Dismiss
- **Checkable** — Checkbox and radio menu item semantics
- **RTL** — Logical inline keys and placement

## Live examples

::demo[menu]

## Code

### Dropdown Menu

```ts
import { MenuDirective, MenuTriggerDirective, MenuItemDirective } from '@quartz-headless/primitives';

<button qzMenuTrigger [menu]="fileMenu" type="button">File</button>

<ng-template #fileMenu>
  <div qzMenu class="menu">
    <button qzMenuItem (selected)="create()">New file</button>
    <button qzMenuItem (selected)="rename()">Rename</button>
    <button qzMenuItem [disabled]="true">Archive</button>
  </div>
</ng-template>
```

### Submenus

```html
<button qzMenuTrigger [menu]="menu" type="button">Share</button>

<ng-template #menu>
  <div qzMenu class="menu">
    <button qzMenuItem [submenu]="shareMenu">Share with</button>
    <ng-template #shareMenu>
      <div qzMenu class="menu">
        <button qzMenuItem>Email</button>
        <button qzMenuItem>Copy link</button>
      </div>
    </ng-template>
  </div>
</ng-template>
```

### Checkbox And Radio Items

```html
<button qzMenuCheckboxItem [(checked)]="showToolbar">Show toolbar</button>

<div qzMenuRadioGroup [(value)]="density">
  <button qzMenuRadioItem value="compact">Compact</button>
  <button qzMenuRadioItem value="comfortable">Comfortable</button>
</div>
```

## Activation modes and delays

Added in 0.20.0. The default is unchanged: a click toggles the menu.

```html
<!-- Opens on hover (after 120 ms) and closes 150 ms after the pointer and focus have left -->
<button qzMenuTrigger [menu]="menu" triggers="hover" [showDelay]="120" [hideDelay]="150">
  Edit
</button>

<!-- Any combination: click, hover and focus -->
<button qzMenuTrigger [menu]="menu" [triggers]="['click', 'hover', 'focus']">Edit</button>
```

`triggers` takes a `MenuTriggerMode` (`'click' | 'hover' | 'focus'`), an array of them, or a space/comma separated string. Unknown entries are ignored; nothing valid left means the default `['click']`, so a menu always keeps a pointer activation. `showDelay` and `hideDelay` (ms, default `0`; negative, `NaN` and non-finite count as `0`) delay click, hover and focus activation alike. Keyboard arrows, programmatic `open()` / `close()`, Escape, outside press, selection, disabling and destruction are never delayed.

| Behaviour           | Rule                                                                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover               | Mouse and pen only. Touch never "hovers": a tap is a click. Opens after `showDelay`; leaving cancels a pending open.                                                                                                                                            |
| Focus               | Focusing the trigger opens it after `showDelay`; leaving focus for anything outside the trigger and the menu closes it after `hideDelay`.                                                                                                                       |
| Focus is not stolen | A menu opened by hover or focus opens **without moving focus**; an unrelated focused control keeps it. Arrow Down / Arrow Up on the trigger then move focus into the menu.                                                                                      |
| Trigger to panel    | The pointer may cross the gap into the portaled panel (and into submenu panels). Closing after a pointer exit waits at least 100 ms, whatever `hideDelay` is, and entering the panel cancels it.                                                                |
| Focus keeps it open | Focus inside the menu counts in every mode: a keyboard user is never closed on because the pointer left.                                                                                                                                                        |
| Independent sources | Pointer and focus are separate intents. The menu stays open until both have ended.                                                                                                                                                                              |
| Click               | With `'click'` in `triggers` (default) a mouse click toggles. Without it, a click only opens or confirms. A click on a menu that hover or focus opened **confirms** it: the pointer leaving no longer closes it (Escape, outside press and selection still do). |
| Keyboard and touch  | Enter and Space (a click from the keyboard), Arrow Down/Up, and touch or pen taps always work, in every mode. Like every click, Enter and Space follow `showDelay`; the arrow keys are immediate.                                                               |
| Escape              | Closes immediately, wherever focus is (a menu opened by hover while focus is elsewhere included), and drops hover and focus intent: it is not reopened by the pointer or focus that is still there, only by a new enter or focus.                               |
| Selection           | Unchanged: choosing an item closes the whole tree and returns focus to the trigger when focus was in the menu.                                                                                                                                                  |

`openWithoutFocus()` opens immediately without moving focus (the way hover and focus intent open the menu); `open()` and `close()` stay immediate and unchanged.

Since 0.20.0, pressing the trigger of an open menu closes it. In 0.19.0 the pointer press counted as an outside press: it closed the menu and the click that followed opened it again. Arrow Down / Arrow Up on the trigger of an open menu now move focus into it, and Escape on the trigger closes the menu or cancels a delayed open; in 0.19.0 neither did anything.

## Groups, labels and separators

::demo[menu-groups]

```ts
import {
  MenuGroupDirective,
  MenuLabelDirective,
  MenuSeparatorDirective,
} from '@quartz-headless/primitives';
```

```html
<div qzMenu class="menu" aria-label="Workspace">
  <div qzMenuGroup>
    <div qzMenuLabel>Account</div>
    <button qzMenuItem>Profile</button>
    <button qzMenuItem [disabled]="true">Billing</button>
  </div>
  <div qzMenuSeparator></div>
  <div qzMenuRadioGroup [(value)]="density">
    <div qzMenuLabel>Density</div>
    <button qzMenuRadioItem value="compact">Compact</button>
    <button qzMenuRadioItem value="comfortable">Comfortable</button>
  </div>
</div>
```

`qzMenuGroup` is `role="group"` and is named by its `qzMenuLabel` through `aria-labelledby`; `qzMenuRadioGroup` is named the same way. A label keeps its own `id` when it has one. Labels, groups and separators (`role="separator"`, `aria-orientation="horizontal"`) are never registered as menu items: they are skipped by arrow keys, Home/End and typeahead, never take focus and cannot be activated. Removing a label removes `aria-labelledby`; groups can be added and removed dynamically.

## Menu vs NavigationMenu

Use Menu for an action menu (`role="menu"`) opened from a button. Use [NavigationMenu](/docs/primitives/navigation-menu) for site navigation with links and disclosure panels.

## Hierarchy, focus and events

- **Ownership.** The item that opens a submenu makes its menu the child's parent at runtime, so the submenu `ng-template` can be declared anywhere: inside the parent, beside the root menu's template, or several levels deep. Choosing an item closes the whole tree (unless `[closeOnSelect]="false"`), Escape closes only the focused level and returns focus to the item that opened it, and destroying the root trigger cleans up every level. No global query or singleton is involved.
- **Focus on opening.** The first item is focused immediately and once more a frame later, because a panel may only become focusable after rendering. The second focus is skipped if a key press or pointer-driven focus move happened in between, so `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter` and `Space` pressed in the opening frame are kept.
- **Events.** `opened` and `closed` fire once per transition. Destroying the trigger while the menu is open reports one `closed`; destroying a closed one reports nothing. A click on an item does not bubble past the item (intentional: the item acts on its own element; use `(selected)` to observe activation). These are documented contracts, not defects.

Labels are plain elements; Quartz does not add visual separators or headings.
