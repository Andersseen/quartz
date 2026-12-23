# CONTEXT — What Quartz Is and Why It Exists

## One-sentence pitch

**Quartz Headless** is a library of unstyled, accessible Angular 21 UI primitives —
"you own the styles, Quartz owns the behaviour."

## The problem it solves

Angular teams that want full design control have two bad options: heavy styled component
libraries (Material, PrimeNG) that fight custom design systems, or writing overlay
positioning, focus traps, drag-and-drop, and keyboard navigation from scratch every time.
Quartz provides only the hard behavioural part — positioning, a11y, keyboard support,
state management — with **zero CSS opinions**, so consumers style everything themselves
(typically with Tailwind or their own design system).

It is the Angular equivalent of what Radix UI / Headless UI are for React, combined with
the shadcn/ui distribution model (copy the source into your project).

## What success looks like

- A small, tree-shakeable set of primitives that work in **zoneless, signals-first
  Angular 21+** apps, including SSR.
- Two consumption paths that both stay first-class:
  1. **Two npm packages** — `@quartz-headless/core` (built from `packages/core/` →
     `packages/core/dist/`) and `@quartz-headless/primitives` (built from
     `packages/primitives/` → `packages/primitives/dist/`, depends on core as a peer
     dependency). The old unscoped `quartz-headless` package is frozen at its last
     published version.
  2. **Copy-source CLI** — `pnpm quartz add <component>` copies raw `.ts` files into a
     consumer project (registry: `cli/registry.js`).
- A live docs/demo site — <https://quartz-headless.andersseen.dev> — built with AnalogJS and
  deployed to Cloudflare Pages, where every primitive has an interactive demo page with
  code snippets.

## Non-goals (do NOT drift here)

- **No visual styling** in either library. No themes, no CSS files, no Tailwind classes in
  `packages/core/` or `packages/primitives/`. Data attributes (`data-qz-*`) and minimal
  structural inline styles (e.g. `position: fixed` for overlays) are the only allowed DOM
  styling.
- **No dependencies** beyond `@angular/*` peer deps, `rxjs`, `tslib`.
- **Not a component kit.** No buttons, inputs, cards. Only behavioural primitives.
- **No Zone.js support paths.** The library assumes `provideZonelessChangeDetection()`.

## Audience

- Angular developers building custom design systems.
- The author's own projects (the demo app itself uses `@voltui/components` from the
  sibling **Volt-UI** project, and the broader **Vertex** ecosystem consumes Quartz).

## Ecosystem / sibling projects

- **Volt-UI** (`@voltui/components`) — the author's _styled_ component library; used in
  the demo app for chrome (theming, layout). Quartz stays headless; Volt is the styled layer.
- **lumen-icons** — the author's icon set, used in the demo app only.
- **Vertex** — a larger project of the author that consumes these libraries.

## Key identifiers

| Thing           | Value                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------ |
| npm packages    | `@quartz-headless/core`, `@quartz-headless/primitives` (legacy: `quartz-headless`, frozen) |
| GitHub          | `Andersseen/quartz`                                                                        |
| Docs site       | https://quartz-headless.andersseen.dev                                                     |
| License         | MIT                                                                                        |
| Angular target  | ^21.0.0 (peer), zoneless, standalone                                                       |
| Selector prefix | `qz-` / `qzCamelCase` (lib), `app-` (demo app)                                             |
