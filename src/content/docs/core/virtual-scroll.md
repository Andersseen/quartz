---
title: Virtual Scroll
description: 'Efficiently render massive lists by only mounting DOM nodes that are visible in the viewport. Fully headless — you control the markup and styling.'
group: Core
order: 36
---

## At a glance

- **Fixed Size** — Optimized for uniform item heights
- **Buffer** — Prerender items outside viewport
- **Scroll To Index** — Programmatic navigation
- **Resize Aware** — Recalculates on viewport resize

## Live examples

::demo[virtual-scroll]

## Code

### 10 000 Items

```html
<div
  class="viewport"
  qzVirtualScroll
  [items]="users()"
  [itemSize]="56"
  [buffer]="4"
  #vs="qzVirtualScroll"
  tabindex="0"
  role="region"
  aria-label="Users"
>
  <div class="content" [style.height.px]="vs.contentHeight()">
    @for (row of vs.visibleItems(); track row.index) {
    <div class="row" [style.top.px]="row.offset">
      <strong>#{{ row.index + 1 }}</strong>
      <span>{{ row.item.name }}</span>
      <small>{{ row.item.email }}</small>
    </div>
    }
  </div>
</div>
```

### What The Directive Exposes

```html
<!-- Template reference -->
<div qzVirtualScroll [items]="items" [itemSize]="50" #vs="qzVirtualScroll">...</div>

<!-- Scroll to index -->
<button (click)="vs.scrollToIndex(0)">Top</button>
<button (click)="vs.scrollToIndex(5000)">Middle</button>
<button (click)="vs.scrollToIndex(vs.count() - 1)">Bottom</button>

<!-- Read signals -->
<p>Rendered: {{ vs.visibleItems().length }} / {{ vs.count() }}</p>
<p>Range: {{ vs.startIndex() + 1 }} - {{ vs.endIndex() + 1 }}</p>
<p>Scroll height: {{ vs.contentHeight() }}px</p>
```

## Contract

Fixed-height virtualization foundation. No variable-height engine, no infinite loading, no item identity management: you own the rows, the `track` expression and the markup.

| Input / member       | Valid range and behaviour                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `itemSize`           | Finite number > 0 (fractions fine). `0`, negative, `NaN` or `±Infinity` are invalid: `contentHeight()` is `0`, `visibleItems()` is empty, `endIndex()` is `-1` — never `NaN`.                    |
| `buffer`             | Floored to a non-negative integer; negative → `0`; `NaN`/`Infinity` → the default (5).                                                                                                           |
| `contentHeight()`    | `count × itemSize` (`0` for an empty collection or invalid size).                                                                                                                                |
| `startIndex()`       | In `[0, count − 1]` for a non-empty collection, otherwise `0`. Includes the buffer.                                                                                                              |
| `endIndex()`         | In `[0, count − 1]`, or `-1` when there is nothing to render. Includes the buffer.                                                                                                               |
| `visibleItems()`     | Only indexes in `[startIndex(), endIndex()]`; `offset = index × itemSize`.                                                                                                                       |
| scroll position      | The host's `scrollTop` is clamped into `[0, contentHeight − viewportHeight]` before windowing, so an overscrolled value or a collection that shrinks while scrolled never leaves a blank window. |
| `scrollToIndex(i)`   | Floors and clamps `i` into `[0, count − 1]` and the maximum scroll offset. Non-finite `i`, an empty collection or invalid `itemSize` is a no-op.                                                 |
| `scrollToOffset(px)` | Clamped into `[0, contentHeight − viewportHeight]`; non-finite is a no-op.                                                                                                                       |

**Platform.** SSR renders a stable first window (viewport height `0` → `buffer + 1` rows) so hydration matches; the viewport is measured after the first client render, which also adopts any initial `scrollTop`.
A single `ResizeObserver` owns size changes (container resize, hidden → visible); it falls back to the host document's window `resize` only where `ResizeObserver` does not exist.
Listeners and the observer are removed on destroy; several viewports on a page are independent.

**Accessibility (consumer-owned).** Give the scroll container `tabindex="0"`, a role (e.g. `region`) and an accessible name so keyboard users can scroll it. Rows that scroll out of the window are
**unmounted**: focus inside an off-screen row is lost, find-in-page and screen-reader "browse" cannot see rows that are not rendered, and `aria-setsize`/`aria-posinset` are not inferred. For lists with interactive
rows, expose `aria-rowcount`/`aria-rowindex` (or `aria-setsize`/`aria-posinset`) yourself and move focus with `scrollToIndex()` before focusing a row. Do not virtualize a list of fewer than a few dozen rows.

**Evidence.** Unit tests (geometry, shrink, size/buffer changes, imperative scroll, listener and observer cleanup, two viewports); installed-package scenarios for real wheel scrolling, imperative scrolling, resize, hidden → visible,
replacement, shrink and observer disconnect in Chromium, Firefox and WebKit (`consumer/e2e/surface.spec.ts`).
