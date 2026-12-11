---
title: Navbar
description: 'Headless navbar behaviour for sticky state, scrolled/stuck hooks, scroll direction, reveal state and responsive mobile menu control.'
group: Primitives
order: 119
---

## At a glance

- **Scroll state** — Thresholded scrolled, stuck and direction signals
- **Reveal** — State-only reveal on scroll-up
- **Menu** — Trigger, ARIA, Escape and outside dismissal
- **CLI** — pnpm quartz add navbar

## Live examples

::demo[navbar]

## Code

### Sticky app bar

```html
<nav qzNavbar sticky reveal="scroll-up" [scrollThreshold]="8">
  <a href="/">Quartz Console</a>

  <a href="/deployments">Deployments</a>
  <a href="/usage">Usage</a>

  <button qzNavbarTrigger>Menu</button>
  <div qzNavbarMenu>
    <a href="/sidebar">Sidebar</a>
    <a href="/navbar">Navbar</a>
    <a href="/stepper">Stepper</a>
  </div>
</nav>
```

## Contract

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, the mobile menu trigger carries `aria-haspopup="menu"`. The `0.17.0` candidate exposes it as a disclosure (`aria-expanded` and `aria-controls`, no `aria-haspopup`). The installed-package check asserts both.

Navbar is headless behaviour for a responsive bar, not a navigation framework. Quartz owns state, ARIA and dismissal; **you own layout and visual hiding**.

- **Menu element.** `qzNavbarMenu` is the _disclosure panel_. While closed Quartz sets `display: none` and `aria-hidden="true"` at every breakpoint, so a closed menu is out of the tab order and the accessibility tree.
  Put inline desktop links **outside** the menu element and hide the trigger yourself with CSS; do not rely on the menu to render a desktop layout.
- **Breakpoint.** `data-qz-responsive` is `mobile` or `desktop` from `ViewportService` (SSR renders `mobile`, then the client corrects it after hydration). With `closeMenuOnDesktop` (default) an open menu closes when the
  viewport crosses the breakpoint; every transition releases scroll lock and restores focus. `menuOpen` is a two-way model, so a parent can open and close it.
- **Dismissal and focus.** Escape and outside pointer close the menu (the trigger is excluded from "outside"); focus enters the menu on open and returns to the previous element on close, on destroy and when the menu is removed.
  `trapFocus` keeps Tab inside the menu; `scrollLock` locks body scroll for as long as the menu is open (turning it off while open unlocks).
- **Scroll state.** The scrolled/stuck/direction hooks follow the page scroller **or any scrolling ancestor of the navbar**; scrolling an unrelated container is ignored. `scrollThreshold` and `directionThreshold` are pixel
  thresholds; with `reveal="scroll-up"` an open menu keeps the bar visible.
- **ARIA.** The trigger is a native `<button>` that carries `aria-expanded` and `aria-controls`; `aria-controls` is emitted only while a menu is rendered, so it never points at a missing element. The menu is a **disclosure of ordinary links**, not an ARIA menu widget, so since 0.28 the trigger no longer sets `aria-haspopup="menu"` (earlier builds announced a "menu button" and implied `role="menu"` keyboard semantics that Navbar never provided). If you need a real menu (menu items, arrow-key navigation), use the Menu primitive.
- **Not provided:** submenus (use Navigation Menu), off-canvas navigation (use Sidebar), modal behaviour (use Dialog).
