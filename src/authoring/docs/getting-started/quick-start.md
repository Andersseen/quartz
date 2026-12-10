---
title: Quick start
description: A working accessible Select in a few lines, then where to go next.
group: Getting started
order: 2
---

Quartz gives you behaviour, ARIA and keyboard handling; you provide every pixel. This example builds a Select with plain CSS hooks. It works with the published `0.16.0` packages:

```bash
npm install @quartz-headless/core@0.16.0 @quartz-headless/primitives@0.16.0
```

::source{file="examples/quick-start/country-select.ts" title="country-select.ts"}

This file is the one the installed-package check compiles (strict AOT, SSR) and drives in Chromium, Firefox and WebKit against both the published `0.16.0` packages and the `0.17.0` candidate. Copying it gives you exactly the code that was tested.

The trigger shows `displayWith(value)`. Without `[displayWith]` it shows the raw value (`fr`), which is rarely what you want on screen.

What you got without writing it: `aria-haspopup`/`aria-expanded`/`aria-controls` on the trigger, a `role="listbox"` popup named after the trigger, arrow/Home/End/type-ahead navigation, Escape and outside-click dismissal, focus restoration, and overlay positioning that flips at viewport edges.

## Live example

::demo[select]

## Where next

- Choose the layer: [Core versus Primitives](/docs/guides/core-vs-primitives)
- Control state with signals: [Signals and controlled state](/docs/guides/signals-and-controlled-state)
- Use Angular Forms: [Angular Forms adapters](/docs/guides/angular-forms)
- Complete, tested recipes: [CRUD form in a dialog](/docs/guides/recipe-crud-form), [Application shell](/docs/guides/recipe-app-shell), [SSR and hydration](/docs/guides/recipe-ssr)
- Browse [Primitives](/docs/primitives/select) and [Core](/docs/core/overlay)
