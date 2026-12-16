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
> In `0.16.0`, `OverlayTriggerDirective` always sets `aria-haspopup="true"` (announced as a menu) and overwrites a value you set. The `0.17.0` release sets none and keeps yours. The installed-package check asserts both.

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

## Measuring before positioning

The first measurement happens before the overlay is placed, while its wrapper is invisible (`opacity: 0`, removed after the first position), so a surface never shows up at the corner and then jumps. The wrapper sizes itself by its content (`width: max-content; max-width: 100vw`) instead of by the space left in its containing block, so a short label such as "Saved locally" is measured on one line even when an ancestor makes the 0×0 overlay container the containing block (a `transform`, `contain` or `filter`). Quartz sets no visual width, class or style on your surface: give it its own `max-width` if it should wrap.

> **Differs in the published 0.17.0.** In 0.17.0 that label measured 58×42 px (wrapped) instead of 101×26 px in Chromium and Firefox in that situation. A `w-max`-style class kept only for this can be removed.

> **Unreleased: 0.19.0 development only.** `ComboboxDirective.overlayAnchor` (an element or `ElementRef`, with `qzComboboxAnchor`) anchors the Combobox popup to a wrapping field; see [Combobox](/docs/primitives/combobox#anchoring-the-popup-to-a-compound-field).

## Local portals and collision handling

> These options are absent from npm latest (0.16.0).

Use a connected container in the same document to inherit a theme or keep an overlay inside a modal.
The configuration is read when the overlay ref is created. Close and reopen a primitive to apply a
new container.

```html
<section #workspace class="theme-workspace">
  <button
    qzOverlayTrigger
    [overlayTemplate]="details"
    [overlayOptions]="{
      portalContainer: workspace,
      axisOffset: { mainAxis: 12, crossAxis: 6 },
      fallbackPlacements: ['top-start', 'right'],
      collisionPadding: 12,
      scrollPolicy: 'reposition'
    }"
  >
    Open details
  </button>
  <ng-template #details>
    <div>Details stay inside the theme scope.</div>
  </ng-template>
</section>
```

Quartz owns the wrapper and its resources. Your application owns the container, including its
stacking context and clipping. The default container is still the application-owned body portal.
A connected local portal supports fixed positioning within a regular ancestor or within a
containing block with translation or positive axis-aligned scale. Rotation, skew and perspective
are outside this contract. The collision boundary is the viewport. A local containing block may
clip the result before the viewport edge. Use local CSS to limit content dimensions.

`axisOffset.mainAxis` overrides the numeric gap. Positive `crossAxis` moves right or down.
An ordered fallback list supersedes `flipAxis` when `flip` is enabled. `shift: false` disables the
final clamp. By default an oversized surface starts at the padded edge on the overflowing axis.

`scrollPolicy` accepts `close`, `reposition` and `ignore`. Ignore suppresses scroll tracking and
keeps resize tracking. When omitted, each primitive keeps its existing policy. Tooltip, Popover,
Menu, Select and Combobox accept `overlayOptions`. Set submenu geometry on
`submenuOverlayOptions`. Set Popover's geometry anchor with `overlayAnchor` (an element or a
viewport-relative virtual point). Popover excludes its trigger and element anchor from outside-pointer dismissal.

A disconnected portal closes its active overlay. A connected CSS-hidden anchor still belongs to
its consumer (close when hiding it). Zero-sized virtual anchors remain valid.
