---
title: Upgrading 0.16 to 0.17
description: What changes when you move from the published 0.16.0 to 0.17.0 - additive API, and the few observable behaviour changes to check (FormField, Toast, Navbar, Overlay trigger, Splitter, Tree).
group: Migration
order: 951
---

`0.17.0` is the first npm release after `0.16.0`. It has **no breaking API change**: the API guard run against the published `0.16.0` tarballs reports 0 BREAKING and 7 ADDITIVE changes.
Both packages move in lockstep, and `@quartz-headless/primitives` peers on `@quartz-headless/core@^0.17.0`.

> [!IMPORTANT]
> **Unreleased: 0.17.0 candidate only.** `0.17.0` is a prepared candidate; the latest published version is still `0.16.0`. The install command below works only once `0.17.0` is on npm; until then, evaluate the candidate tarballs as described on [Versions and availability](/docs/reference/versions#evaluating-the-candidate). The API is a freeze candidate, not frozen.

## Peer dependencies

`0.16.0` declares `@angular/*@^21.0.0` (21.0 does not actually compile; Angular 22 does not install). `0.17.0` declares `^21.2.0 || ^22.0.0`. Move to Angular 21.2 or later before upgrading.

## Upgrade

```bash
npm install @quartz-headless/core@^0.17.0 @quartz-headless/primitives@^0.17.0
```

Install both together and never mix lines. What npm does with a mixed pair depends on the direction (measured by the upgrade scenario): Primitives 0.17 next to Core 0.16 is refused with `ERESOLVE`; Core 0.17 next to Primitives 0.16 is **not** refused: npm prints an `ERESOLVE overriding peer dependency` warning, installs it, and `npm ls` then fails with an `invalid` entry. Treat that warning as an error in CI. Do not silence this with `--force` or `--legacy-peer-deps`. If you use the CLI (`quartz add`), re-run it for the pieces you copied and review the diff; copied files are yours.

## Behaviour to check

| Area                          | 0.16.0                                                                                   | 0.17.0                                                       | Action                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| FormField `aria-invalid`      | Set on a pristine invalid control                                                        | Set only once the field is touched or the form was submitted | None, unless a test asserts it before interaction                  |
| Toast live region             | `role="status"`/`alert` on the `.qz-toast` root                                          | On `.qz-toast__body`; the root has no role                   | See [Toast DOM and CSS hooks](#toast-dom-and-css-hooks)            |
| Navbar trigger                | `aria-haspopup="menu"` (a disclosure, not a menu)                                        | Removed; `aria-expanded` and `aria-controls` remain          | None, unless a test or style keys on `aria-haspopup`               |
| `qzOverlayTrigger` ARIA       | Always set `aria-haspopup="true"` (read as "menu")                                       | No `aria-haspopup`; a value you set yourself is kept         | See [Overlay trigger semantics](#overlay-trigger-semantics)        |
| Splitter modified keys        | Arrow/Home/End with Alt, Ctrl, Meta or Shift moved the separator and were consumed       | Ignored; the browser or your application receives them       | Update shortcuts or tests that relied on a modified key moving it  |
| Tree custom node template     | A control inside the template also selected its row                                      | The control keeps its own click; select explicitly           | See [Tree custom templates](#tree-custom-templates)                |
| Tree keyboard in nested nodes | `Enter`/`Space` on a child also reached the parent row, so the **ancestor** was selected | Only the focused node handles its keys                       | None (this fixes 0.16.0); update tests that encoded the old result |
| Generated ids and SSR         | `qz-*-N` ids came from a module counter and differed between server and browser          | Application-scoped ids; the server's ids survive hydration   | None; remove any workaround that pinned ids                        |
| Toast dismissal and focus     | Dismissing a focused toast left focus on `body`                                          | Focus returns to the element you came from                   | None; no API change. Update tests that expected `body`             |
| Tree selection                | Implicit                                                                                 | Explicit, tested contract (see the Tree guide)               | None                                                               |

## Core corrections

These fix defects whose code is unchanged since the 0.16.0 release. Review them if your tests encoded the old results.

| Area                | 0.16.0                                                       | 0.17.0                                                               |
| ------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| Focus, radio groups | Every radio counted as a Tab stop; a modal could leak Tab    | A checked group is one stop; initial focus goes to the checked radio |
| Focus, `<details>`  | Content of a closed `<details>` counted as focusable         | Only its summary                                                     |
| Scroll lock         | Closing a dialog could erase an inline `overflow-x`/`-y`     | Inline overflow is restored exactly                                  |
| Collections         | After a keyed reorder, arrows followed the old order         | Arrows follow the rendered order                                     |
| Overlay             | Anchor padding/border changes and `setAnchor` were untracked | Tracked; the portal container is removed with the application        |
| Escape and IME      | Escape during text composition closed the layer              | It only cancels the composition                                      |
| Splitter            | A drag survived `disabled`                                   | It ends                                                              |

## Toast DOM and CSS hooks

The live region moved from the toast root to its body so assistive technology announces the message rather than the whole container. If your stylesheet or test selected the root by role, for example
`.qz-toast[role='status']`, select by the stable attribute instead:

```css
/* before */
.qz-toast[role='status'] {
  border-left-width: 6px;
}
/* after: works in 0.16.0 and 0.17.0 */
.qz-toast[data-qz-type='success'] {
  border-left-width: 6px;
}
```

Tests that look up the announcement should query `getByRole('status')` (it now resolves to the body), not the root element.

## Overlay trigger semantics

`aria-expanded` and activation are unchanged. If your overlay really is a menu or a dialog, say so on the host; `qzOverlayTrigger` no longer guesses:

```html
<button qzOverlayTrigger [overlayTemplate]="tpl" aria-haspopup="dialog">Filters</button>
```

This is a change in rendered accessibility semantics even though no TypeScript declaration changed. Tests or styles that select `[aria-haspopup]` on such a trigger need another hook (`.qz-overlay-trigger` exists in both versions).

## Tree custom templates

In a custom node template (`qzTreeNode`), an interactive control such as a button keeps its own click. It no longer selects the row as a side effect. Call `select()` from the template context where you want both:

```html
<button (click)="open(node.id); select()">Open</button>
```

Plain rows (default template) and keyboard selection are unchanged.

## Additive API

See the [compatibility report](https://github.com/Andersseen/quartz/blob/main/docs/releases/0.17.0-compatibility-report.md) for the full list with classification. Members that are public only because of TypeScript
visibility limits are listed in [`accidental-public-api.md`](https://github.com/Andersseen/quartz/blob/main/docs/api/accidental-public-api.md). No member that exists in the published `0.16.0` was removed.

## Verified

The repository's upgrade scenario installs the real `0.16.0` packages, builds and exercises one application (overlays, Forms, Select, Combobox, FormField, Toast, Accordion, Tree, Navbar, Stepper, Overlay trigger, VirtualScroll, SSR and hydration), swaps in
the `0.17.0` candidate tarballs, and then applies only the two edits above. It does not patch installed Quartz files.
