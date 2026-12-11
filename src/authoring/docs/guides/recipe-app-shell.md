---
title: 'Recipe: application shell'
description: A responsive shell with Navbar, NavigationMenu and an account Popover, compiled and driven at desktop and mobile widths against the published 0.16.0 packages and the 0.17.0 candidate.
group: Guides
order: 14
---

A top bar that shows a NavigationMenu with a **Products** flyout and an **Account** popover on wide screens, and the same destinations in the Navbar's disclosure menu on narrow screens. Which layout is visible is decided by **your** CSS; Quartz reports the breakpoint in `data-qz-responsive` and owns the open state, dismissal and focus return.

The installed-package check compiles this file (strict AOT, SSR) in a fresh application and drives it at a 1280 px and a 390 px viewport in Chromium, Firefox and WebKit, against both the published `0.16.0` packages and the `0.17.0` candidate.

```bash
npm install @quartz-headless/core@0.16.0 @quartz-headless/primitives@0.16.0
```

::source{file="examples/recipes/app-shell/app-shell.ts" title="app-shell.ts"}

## What the browser check covers

- **Desktop:** the Products flyout opens and closes with Escape; the Account popover opens and closes, and focus returns to its trigger.
- **Mobile:** the menu button opens the disclosure; Escape closes it and focus returns to the button; the desktop navigation is hidden by the example's media query.
- No console errors and no hydration warnings at either width.

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, the Navbar menu button carries `aria-haspopup="menu"`, so screen readers announce a menu that is not one. The `0.17.0` candidate exposes a disclosure (`aria-expanded` and `aria-controls` only). The browser check asserts each version's attribute. See [Navbar](/docs/primitives/navbar#contract).

## Adapting it

- Set `[breakpoint]` to the width where your layout switches, and use the same value in your media query.
- Put your router links in the NavigationMenu and the mobile menu. Quartz does not read the router.
