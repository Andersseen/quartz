---
title: Splitter
description: 'Resizable panel system with keyboard navigation, touch support, and flexible constraints. Perfect for IDE-style layouts and dashboards.'
group: Core
order: 34
---

## At a glance

- **Horizontal & Vertical** — Both orientations
- **Keyboard Nav** — Arrow keys, Home, End
- **Touch Support** — Mobile friendly
- **Constraints** — Min/max size limits

## Live examples

::demo[splitter]

## Code

### Horizontal Splitter

```html
<div
  qzSplitterContainer
  orientation="horizontal"
  [minSize]="20"
  [maxSize]="80"
  [defaultPosition]="40"
  (positionChange)="onPositionChange($event)"
>
  <div qzSplitterPanel="true">Panel A</div>
  <div qzSplitterHandle aria-label="Resize panels A and B"></div>
  <div qzSplitterPanel="false">Panel B</div>
</div>
```

### Vertical Splitter

```html
<div
  qzSplitterContainer
  orientation="vertical"
  [minSize]="20"
  [maxSize]="80"
  [defaultPosition]="55"
>
  <div qzSplitterPanel="true">Top Panel</div>
  <div qzSplitterHandle aria-label="Resize top and bottom panels"></div>
  <div qzSplitterPanel="false">Bottom Panel</div>
</div>
```

## Resizable behavior

The Splitter backs the **Resizable** pattern; see [Resizable](/docs/primitives/resizable) for units (percent of the container), the ARIA contract (`aria-orientation` is the separator's own axis), RTL mirroring, `disabled`, the `resizing` state and the pointer lifecycle (`pointerup`, `pointercancel` and `lostpointercapture` end a drag).

> **Differs in the published 0.17.0.** The candidate adds Enter and double-click to collapse or restore the primary panel.

## Keyboard

> [!NOTE]
> In `0.16.0`, Arrow, Home and End with Alt, Ctrl, Meta or Shift also move the separator and the key is consumed. The `0.17.0` release ignores modified keys and leaves them to the browser and assistive technology.

Unmodified Arrow keys on the layout axis, Home and End move the separator; Enter and a double click collapse and restore the primary panel (candidate only). Combinations with Alt, Ctrl, Meta or Shift are left to the browser and the application. The full table is on the [Resizable](/docs/primitives/resizable) page.

## Interrupted drags

Disabling the container ends a drag; re-enabling does not resume it. The container is measured on every move, so resizing it mid-drag is safe. One handle and one primary panel per container.
