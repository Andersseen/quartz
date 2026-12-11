---
title: Overlay
description: 'Portal-based positioning system with smart auto-flip, click-outside handling, and scroll management. Build dropdowns, popovers, and menus with full control.'
group: Core
order: 31
---

## At a glance

- **12 Placements** — All position combinations
- **Auto-flip** — Smart viewport detection
- **Click Outside** — Automatic close handling
- **Scroll Close** — Close on scroll option

## Live examples

::demo[overlay]

## Code

### Menu Dropdown

```html
<button qzOverlayTrigger [overlayTemplate]="dropdownTpl" placement="bottom-start">Open menu</button>

<ng-template #dropdownTpl>
  <div class="dropdown">
    <button class="dropdown__item">Edit</button>
    <button class="dropdown__item">Delete</button>
  </div>
</ng-template>
```

### Auto-flip & Placements

```html
<button qzOverlayTrigger [overlayTemplate]="popoverTpl" placement="top" [flip]="true">Open</button>
```

### Select / Combobox

```html
<button
  qzOverlayTrigger
  [overlayTemplate]="selectTpl"
  placement="bottom-start"
  [matchAnchorWidth]="true"
>
  Select option
</button>
```

### Hover Tooltips

```html
<!-- Hover tooltip via TooltipDirective -->
<span qzTooltip="Save changes" tooltipPlacement="top"> 💾 </span>

<!-- Template-based tooltip -->
<button [qzTooltip]="statsTpl" tooltipPlacement="bottom">View Stats</button>
```

### Programmatic Usage

```ts
const overlayRef = this.overlayService.create(templateRef, viewContainerRef, anchorElement, {
  placement: 'bottom-start',
  offset: 8,
});

overlayRef.open();
```

## Accessibility of the trigger

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, `OverlayTriggerDirective` always sets `aria-haspopup="true"` (announced as a menu) and overwrites a value you set. The `0.17.0` candidate sets none and keeps yours. The installed-package check asserts both.

`qzOverlayTrigger` is a generic positioning and interaction primitive. It sets `aria-expanded` to the open state and handles activation (a native `<button>` or `<a href>` through its click; any other focusable host through Enter and Space). It does **not** know what your template contains, so it sets no `aria-haspopup`, no `aria-controls` and no role on the content.

Supply the semantics that match what you render:

```html
<button qzOverlayTrigger [overlayTemplate]="details" aria-haspopup="dialog">Details</button>

<ng-template #details>
  <div role="dialog" aria-label="Details">…</div>
</ng-template>
```

Use `aria-haspopup="menu"` only for a real ARIA menu with menu keyboard behaviour (or use [Menu](/docs/primitives/menu), which provides both). A disclosure of ordinary content or links needs no `aria-haspopup`. A non-native host also needs `tabindex="0"` and a role such as `role="button"`.

Releases up to 0.16.0 set `aria-haspopup="true"`, which assistive technology reads as "menu".

## Tracking and limits

- While open, the overlay follows window resize, border-box size changes of its content and anchor (including an anchor set with `setAnchor`) and, with `closeOnScroll: false`, ancestor scroll. Removing the anchor closes it.
- A move that changes neither size nor scroll needs `updatePosition()`.
- Oversized content is clamped to the viewport margin, not resized: give it `max-height` and `overflow`.
- Hiding an anchor without removing it does not close the overlay. An anchor with no box (`display: none`) is measured as a zero rectangle at the viewport origin, so the overlay moves to the corner; a `visibility: hidden` anchor keeps its box and the overlay stays put. Close the overlay yourself when you hide its anchor.
- One Angular application per document is the verified setup: generated ids are unique per application, not per page.
- The scroll containers that dismiss an overlay are the ones found when it opened.
