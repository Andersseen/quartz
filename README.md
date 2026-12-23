<div align="center">

# 🪨 Quartz Headless

### Unstyled, accessible Angular UI primitives.

**You own the styles — Quartz owns the behaviour.**

[![core npm version](https://img.shields.io/npm/v/@quartz-headless/core?style=flat-square&color=7c3aed&label=core)](https://www.npmjs.com/package/@quartz-headless/core)
[![primitives npm version](https://img.shields.io/npm/v/@quartz-headless/primitives?style=flat-square&color=7c3aed&label=primitives)](https://www.npmjs.com/package/@quartz-headless/primitives)
[![CI/CD](https://img.shields.io/github/actions/workflow/status/Andersseen/quartz/deploy.yml?branch=main&style=flat-square&color=7c3aed&label=ci%2Fcd)](https://github.com/Andersseen/quartz/actions/workflows/deploy.yml)
[![core size](https://img.shields.io/bundlephobia/minzip/@quartz-headless/core?style=flat-square&color=7c3aed&label=core%20min%2Bgzip)](https://bundlephobia.com/package/@quartz-headless/core)
[![Angular](https://img.shields.io/badge/npm%200.20.0-Angular%2021.2%20and%2022-dd0031?style=flat-square)](https://angular.dev)
[![license](https://img.shields.io/github/license/Andersseen/quartz?style=flat-square&color=7c3aed)](LICENSE)

**[🌐 Live docs & demos](https://quartz-headless.andersseen.dev)** · [📦 Core](https://www.npmjs.com/package/@quartz-headless/core) · [📦 Primitives](https://www.npmjs.com/package/@quartz-headless/primitives) · [🐛 Report a bug](https://github.com/Andersseen/quartz/issues)

</div>

---

Quartz is the **behaviour layer** for Angular design systems — overlay positioning, focus
traps, drag &amp; drop, keyboard navigation and reactive state — with **no bundled visual theme**.
It is Radix UI / Headless UI _for Angular_, combined with the shadcn/ui "copy the source into
your project" distribution model.

Quartz ships as two packages: **`@quartz-headless/core`** (low-level infrastructure — think
Angular CDK) and **`@quartz-headless/primitives`** (accessible UI patterns built on Core).

```ts
// Behaviour in, styling yours.
import { OverlayTriggerDirective } from '@quartz-headless/core';

@Component({
  imports: [OverlayTriggerDirective],
  template: `
    <button qzOverlayTrigger [overlayTemplate]="menu" placement="bottom-start">Open</button>
    <ng-template #menu><div class="your-styles">…</div></ng-template>
  `,
})
export class Demo {}
```

## ✨ Why Quartz

|                         |                                                                                                                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🎨 **No visual theme**  | No theme or visual design opinions. Structural portal/layout styles only where behaviour requires them; use `data-qz-*` hooks for your UI.                                                                                          |
| ⚡ **Zoneless**         | Built for `provideZonelessChangeDetection()` — signals all the way down.                                                                                                                                                            |
| ♿ **Accessible**       | WAI-ARIA roles, focus management and full keyboard support baked in, tested with axe and in three browser engines. **A screen-reader review of the current version is still pending** ([status](#-requirements-and-compatibility)). |
| 🌳 **Tree-shakeable**   | Standalone directives &amp; services with no import-time side effects.                                                                                                                                                              |
| 🖥️ **SSR-safe**         | Guards DOM access so it runs cleanly under Angular server rendering.                                                                                                                                                                |
| 📦 **Two ways to ship** | Install the npm package _or_ copy the raw source with the CLI — your call.                                                                                                                                                          |

## 🚀 Install

### Option A — npm packages

```bash
# Latest published: tested on Angular 21.2 and 22.
npm install @quartz-headless/core@0.20.0 @quartz-headless/primitives@0.20.0
# or just the core package if you're building your own patterns on top of it:
npm install @quartz-headless/core@0.20.0
```

```ts
// app.config.ts
import { provideZonelessChangeDetection } from '@angular/core';

export const appConfig: ApplicationConfig = {
  providers: [provideZonelessChangeDetection()],
};
```

> The previous unscoped `quartz-headless` package is **frozen** at its last published
> version — new work happens in the two packages above.

### Option B — copy the source (shadcn-style)

The CLI copies raw TypeScript into your project, so you own the code and can modify it freely.

```bash
git clone https://github.com/Andersseen/quartz.git
cd quartz && pnpm install

pnpm quartz list                    # see everything available
pnpm quartz add overlay             # add one Core piece (+ its Core deps)
pnpm quartz add dialog splitter     # add several at once
pnpm quartz add toast --output src/app/ui
```

Files land flat in your project's `src/lib/components/<name>/` (auto-detected) or the
`--output` path. **Core** pieces are pure copy-source with zero npm dependencies; copying one also
copies the Core siblings it needs (`overlay` brings `dismiss` and `directionality`). **Primitives**
use `@quartz-headless/core` as an installed npm package: `pnpm quartz add dialog` copies only
`dialog/` and tells you to install Core. `pnpm quartz list` shows every piece.

## 🧩 What is included

Try every piece in the [component catalogue](https://quartz-headless.andersseen.dev/components).

| Primitive                                                                                       | Package                       | What it gives you                                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| [`overlay`](https://quartz-headless.andersseen.dev/docs/core/overlay)                           | `@quartz-headless/core`       | Portal-based positioning for dropdowns, menus and popovers                         |
| [`dialog`](https://quartz-headless.andersseen.dev/docs/primitives/dialog)                       | `@quartz-headless/primitives` | Service-driven dialog &amp; drawer with backdrop and focus trap                    |
| [`splitter`](https://quartz-headless.andersseen.dev/docs/core/splitter)                         | `@quartz-headless/core`       | Resizable panels with keyboard, touch and ARIA slider semantics                    |
| [`toast`](https://quartz-headless.andersseen.dev/docs/primitives/toast)                         | `@quartz-headless/primitives` | Notification system with position groups and auto-dismiss                          |
| [`drag-drop`](https://quartz-headless.andersseen.dev/docs/core/drag-drop)                       | `@quartz-headless/core`       | Native HTML drag &amp; drop with sortable drop zones                               |
| [`tooltip`](https://quartz-headless.andersseen.dev/docs/primitives/tooltip)                     | `@quartz-headless/primitives` | Hover/focus tooltip with configurable placement                                    |
| [`tree`](https://quartz-headless.andersseen.dev/docs/primitives/tree)                           | `@quartz-headless/primitives` | Tree view with roving tabindex, WAI-ARIA keyboard nav &amp; lazy per-level loading |
| [`listbox`](https://quartz-headless.andersseen.dev/docs/primitives/listbox)                     | `@quartz-headless/primitives` | Single/multi selection with WAI-ARIA keyboard navigation and type-ahead            |
| [`menu`](https://quartz-headless.andersseen.dev/docs/primitives/menu)                           | `@quartz-headless/primitives` | Dropdown menu with submenus, checkbox/radio items, RTL and type-ahead              |
| [`popover`](https://quartz-headless.andersseen.dev/docs/primitives/popover)                     | `@quartz-headless/primitives` | Non-modal interactive floating content with dismiss and optional initial focus     |
| [`combobox`](https://quartz-headless.andersseen.dev/docs/primitives/combobox)                   | `@quartz-headless/primitives` | Editable suggestions with input focus, active-descendant navigation and filtering  |
| [`select`](https://quartz-headless.andersseen.dev/docs/primitives/select)                       | `@quartz-headless/primitives` | Button-triggered single select with listbox popup and type-ahead                   |
| [`tabs`](https://quartz-headless.andersseen.dev/docs/primitives/tabs)                           | `@quartz-headless/primitives` | Tablist, tabs and panels with roving focus, orientation and RTL support            |
| [`accordion`](https://quartz-headless.andersseen.dev/docs/primitives/accordion)                 | `@quartz-headless/primitives` | Single, collapsible or multiple disclosure sections                                |
| [`switch`](https://quartz-headless.andersseen.dev/docs/primitives/switch)                       | `@quartz-headless/primitives` | Button-based ARIA switch with controlled checked state                             |
| [`checkbox`](https://quartz-headless.andersseen.dev/docs/primitives/checkbox)                   | `@quartz-headless/primitives` | Button-based ARIA checkbox with checked, unchecked and mixed state                 |
| [`radio-group`](https://quartz-headless.andersseen.dev/docs/primitives/radio-group)             | `@quartz-headless/primitives` | Standalone radio selection with roving focus, orientation and RTL support          |
| [`toggle`](https://quartz-headless.andersseen.dev/docs/primitives/toggle)                       | `@quartz-headless/primitives` | Pressed/unpressed button semantics with `aria-pressed`                             |
| [`toggle-group`](https://quartz-headless.andersseen.dev/docs/primitives/toggle-group)           | `@quartz-headless/primitives` | Single or multiple toggle-button selection with roving focus                       |
| [`slider`](https://quartz-headless.andersseen.dev/docs/primitives/slider)                       | `@quartz-headless/primitives` | Single-thumb ARIA slider with keyboard, pointer, decimal step and RTL support      |
| [`virtual-scroll`](https://quartz-headless.andersseen.dev/docs/core/virtual-scroll)             | `@quartz-headless/core`       | Windowed rendering for long lists                                                  |
| [`viewport`](https://quartz-headless.andersseen.dev/docs/core/viewport)                         | `@quartz-headless/core`       | Reactive breakpoint service + `ViewportMatchDirective`                             |
| [`directionality`](https://quartz-headless.andersseen.dev/docs/core/directionality)             | `@quartz-headless/core`       | LTR/RTL resolution + logical inline-start/end and keyboard helpers                 |
| [`scroll-lock`](https://quartz-headless.andersseen.dev/docs/core/scroll-lock)                   | `@quartz-headless/core`       | Per-Document body scroll locking for modal and floating workflows                  |
| [`collection`](https://quartz-headless.andersseen.dev/docs/core/collection)                     | `@quartz-headless/core`       | Active item, roving focus and type-ahead state for option lists                    |
| [`focus`](https://quartz-headless.andersseen.dev/docs/core/focus)                               | `@quartz-headless/core`       | Focus trap, initial focus and focus restoration                                    |
| [`dismiss`](https://quartz-headless.andersseen.dev/docs/core/dismiss)                           | `@quartz-headless/core`       | Escape and outside-press dismissal for stacked layers                              |
| [`drawer`](https://quartz-headless.andersseen.dev/docs/primitives/drawer)                       | `@quartz-headless/primitives` | Edge-anchored dialog                                                               |
| [`resizable`](https://quartz-headless.andersseen.dev/docs/primitives/resizable)                 | `@quartz-headless/core`       | Resizable panel recipe built on Splitter                                           |
| [`range-slider`](https://quartz-headless.andersseen.dev/docs/primitives/range-slider)           | `@quartz-headless/primitives` | Two-thumb slider with a `{ low, high }` value                                      |
| [`date-picker`](https://quartz-headless.andersseen.dev/docs/primitives/date-picker)             | `@quartz-headless/primitives` | Calendar popup with keyboard navigation, limits and locale support                 |
| [`date-range-picker`](https://quartz-headless.andersseen.dev/docs/primitives/date-range-picker) | `@quartz-headless/primitives` | Start and end date selection in one calendar                                       |
| [`form-field`](https://quartz-headless.andersseen.dev/docs/primitives/form-field)               | `@quartz-headless/primitives` | Label, description and error relationships for native and Quartz controls          |
| [`input-otp`](https://quartz-headless.andersseen.dev/docs/primitives/input-otp)                 | `@quartz-headless/primitives` | One-time-code input                                                                |
| [`file-upload`](https://quartz-headless.andersseen.dev/docs/primitives/file-upload)             | `@quartz-headless/primitives` | File selection and drop area                                                       |
| [`autofill`](https://quartz-headless.andersseen.dev/docs/primitives/autofill)                   | `@quartz-headless/primitives` | Detects browser autofill on native inputs                                          |
| [`navigation-menu`](https://quartz-headless.andersseen.dev/docs/primitives/navigation-menu)     | `@quartz-headless/primitives` | Site navigation with flyout panels                                                 |
| [`toolbar`](https://quartz-headless.andersseen.dev/docs/primitives/toolbar)                     | `@quartz-headless/primitives` | Grouped controls behind one Tab stop                                               |
| [`pagination`](https://quartz-headless.andersseen.dev/docs/primitives/pagination)               | `@quartz-headless/primitives` | Page navigation state and semantics                                                |
| [`sidebar`](https://quartz-headless.andersseen.dev/docs/primitives/sidebar)                     | `@quartz-headless/primitives` | Collapsible, responsive application sidebar                                        |
| [`navbar`](https://quartz-headless.andersseen.dev/docs/primitives/navbar)                       | `@quartz-headless/primitives` | Responsive navigation bar with a mobile disclosure                                 |
| [`stepper`](https://quartz-headless.andersseen.dev/docs/primitives/stepper)                     | `@quartz-headless/primitives` | Multi-step flow state and semantics                                                |
| [`progress`](https://quartz-headless.andersseen.dev/docs/primitives/progress)                   | `@quartz-headless/primitives` | Determinate and indeterminate progress                                             |
| [`meter`](https://quartz-headless.andersseen.dev/docs/primitives/meter)                         | `@quartz-headless/primitives` | Value within a known range                                                         |
| [`avatar`](https://quartz-headless.andersseen.dev/docs/primitives/avatar)                       | `@quartz-headless/primitives` | Image with a fallback                                                              |

Every primitive is **zoneless**, **standalone** and **tree-shakeable**. Drag &amp; drop follows the browser's native pointer-based HTML DnD model; keyboard drag-and-drop is intentionally deferred to a dedicated future primitive.

## 🛠 Example

```ts
import { Component, inject, ViewContainerRef, TemplateRef, viewChild } from '@angular/core';
import { DialogService } from '@quartz-headless/primitives';

@Component({
  template: `
    <button (click)="open()">Open dialog</button>
    <ng-template #tpl let-ref>
      <div class="your-modal">
        <h2>Delete item?</h2>
        <button (click)="ref.close()">Cancel</button>
      </div>
    </ng-template>
  `,
})
export class Example {
  private dialog = inject(DialogService);
  private vcr = inject(ViewContainerRef);
  private tpl = viewChild.required<TemplateRef<unknown>>('tpl');

  open() {
    this.dialog.open(this.tpl(), this.vcr, { position: 'center' });
  }
}
```

### Styling the text tooltip

`qzTooltip="…"` renders a `div` in `document.body` with the hooks `.qz-tooltip`, `[data-qz-tooltip]` and
`role="tooltip"`. Quartz only sets positioning inline styles, so put the visual styles in a global stylesheet:

```css
[data-qz-tooltip] {
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm, 6px);
  background: var(--color-neutral-900, #111827);
  color: var(--color-neutral-50, #f9fafb);
  font-size: var(--text-xs, 0.75rem);
}
```

See the [tooltip docs](https://quartz-headless.andersseen.dev/docs/primitives/tooltip#styling-text-tooltips) for every hook.

## 📋 Requirements and compatibility

| Published | Angular peers          | Verified Angular versions |
| --------- | ---------------------- | ------------------------- |
| `0.20.0`  | `^21.2.0 \|\| ^22.0.0` | 21.2.0, 21.2.25, 22.2.4   |

`rxjs` is `^7.8.0`; Node is whatever your Angular version requires ([table](https://angular.dev/reference/versions)). Evidence and limits for each column: [docs/compatibility.md](docs/compatibility.md).

**Project status.** npm serves `0.20.0` (published through the guarded release workflow; the manual accessibility gates were waived by the maintainer, see its [acceptance record](docs/releases/0.20.0-acceptance.md)). Screen-reader review of this version is still owed. The next candidate is `0.21.0`, not published; see its [acceptance record](docs/releases/0.21.0-acceptance.md).

The official website (landing page, searchable [component catalogue](https://quartz-headless.andersseen.dev/components) and documentation) is a separate engineering track from the npm releases; see [docs/roadmap/0.20-website-experience.md](docs/roadmap/0.20-website-experience.md).

No runtime dependencies beyond `@angular/*`, `rxjs` and `tslib`.

## 💻 Local development

```bash
pnpm install
pnpm start          # dev server → http://localhost:5173
pnpm build:lib      # build both libraries → packages/core/dist/, packages/primitives/dist/
pnpm test           # unit tests (Vitest)
pnpm e2e            # end-to-end tests (Playwright)
pnpm typecheck      # type check both libs + app
pnpm lint           # lint
```

The demo/docs site is an [AnalogJS](https://analogjs.org) app deployed to **Cloudflare Pages**
(`pnpm pages:deploy`). See [`docs/ai/`](docs/ai/) for architecture and contribution notes —
in particular, read `docs/ai/ARCHITECTURE.md` before changing how the two packages resolve
each other; the constraints there (why cross-package imports must go through `node_modules`
and not a source-pointing tsconfig path) aren't obvious and are easy to accidentally break.

### Adding a primitive

1. Create `packages/core/src/<name>/` (low-level infrastructure) or
   `packages/primitives/src/<name>/` (accessible UI pattern) following the existing pattern.
2. Export it from that package's `src/public-api.ts`.
3. Register it in `cli/registry.js` (name, `layer`, files, `deps` for Core-internal
   siblings or `peerDeps: ['@quartz-headless/core']` for a new Primitive).
4. Add a demo page at `src/app/pages/(docs)/<name>.page.ts`, importing from
   `@quartz-headless/core` or `@quartz-headless/primitives` as appropriate.

## 🤝 Contributing

Issues and PRs are welcome. Run `pnpm test`, `pnpm lint` and `pnpm typecheck` before opening a
PR — the pre-commit hook and CI enforce all three.

## 📄 License

[MIT](LICENSE) © [Andersseen](https://github.com/Andersseen)
