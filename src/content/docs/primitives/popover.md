---
title: Popover
description: 'A non-modal floating surface for interactive content. It composes Overlay dismissal and positioning without trapping focus or forcing dialog semantics.'
group: Primitives
order: 100
---

> **Differs in the published 0.21.0.** There, removing the focused element sends the focus to the page. In the 0.22.0 candidate it moves to the first element of the panel, or to the panel.

## At a glance

- **Interactive** — Buttons, links and form controls can live inside
- **Non Modal** — No focus trap by default
- **Dismissable** — Escape, outside pointer and scroll close it
- **Positioned** — Placement, offset, flip and width matching

## Live examples

::demo[popover]

## Code

### Basic Popover

```ts
import { PopoverDirective, PopoverTriggerDirective } from '@quartz-headless/primitives';

<button qzPopoverTrigger [popover]="details" type="button">
  Details
</button>

<ng-template #details>
  <div qzPopover class="popover">
    <button type="button">Focusable action</button>
  </div>
</ng-template>
```

### Controlled State

```html
<button qzPopoverTrigger [popover]="settings" [(open)]="open" [autoFocus]="true">Settings</button>
```

## Delays: `showDelay` and `hideDelay`

Added in 0.20.0.

```html
<button qzPopoverTrigger [popover]="details" [showDelay]="200" [hideDelay]="100">Details</button>
```

| Input       | Default | Applies to                                         | Invalid values                                           |
| ----------- | ------- | -------------------------------------------------- | -------------------------------------------------------- |
| `showDelay` | `0`     | a trigger click or keyboard activation that opens  | negative, `NaN`, non-finite and non-numeric count as `0` |
| `hideDelay` | `0`     | a trigger click or keyboard activation that closes | same                                                     |

With the defaults nothing changes: opening and closing are synchronous.

**Precedence.** A user activation (click, Enter, Space) is delayed. Everything below is immediate and wins over a pending delay:

- the programmatic `open()` / `close()` methods and the `[(open)]` model;
- Escape, a press outside, a scroll dismissal, disabling the trigger and destroying it.

**Cancellation.** A second activation while a transition is pending cancels it (it does not queue another). Escape and a press outside the trigger cancel a pending _open_, so a popover that was never visible cannot appear afterwards. Disabling the trigger drops the pending transition; re-enabling does not resurrect it. While a delay is pending the `open` model and `aria-expanded` keep reporting the real (closed) state, and `opened` / `closed` fire once per actual transition. Focus is restored exactly as without delays: to the previously focused element when a popover closes by Escape or activation.

## Arrow geometry

Set `arrowSize` (px) and optionally `arrowPadding` on the trigger to receive geometry for an arrow you render yourself.

::demo[popover-arrow]

::playground[quartz-popover-arrow]

```html
<button
  qzPopoverTrigger
  [popover]="tpl"
  placement="bottom"
  [arrowSize]="10"
  [arrowPadding]="8"
  #pop="qzPopoverTrigger"
>
  Details
</button>

<ng-template #tpl let-arrow="arrow" let-placement="placement" let-open="open">
  <div qzPopover class="popover" style="position: relative">
    <button type="button">Action</button>
    @if (arrow()?.available) {
    <i class="arrow" [style.left.px]="arrow()!.offset"></i>
    }
  </div>
</ng-template>
```

The context values are signals (`arrow`, `placement`, `open`) and the trigger exposes `arrow()` and `resolvedPlacement()` while open (`null` when closed). The panel also gets `data-side`, `data-placement`, `--qz-arrow-x`/`--qz-arrow-y` and `data-qz-arrow="hidden"`, so a pure-CSS arrow works too. See [Tooltip](/docs/primitives/tooltip#arrow-geometry) for the exact meaning of `side`, `edge`, `offset`, `centerOffset` and `available`.

The arrow follows the actual surface after flip, shift, resize and (since a Popover closes on scroll) every reposition; it never keeps a stale position after flipping. `aria-expanded` mirrors the real state, and `aria-controls` references the panel only while it is mounted. Focus handling is unchanged: Escape, outside press and `autoFocus` behave as before. In RTL, `bottom-start` resolves to a physical `bottom-end`, and `arrow().placement` reports the physical value.

## Limitations

Quartz does not render the arrow. Arrow geometry is computed from the overlay's final, clamped position; if the anchor leaves the viewport, the arrow is reported unavailable rather than guessed.
