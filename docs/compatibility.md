# Compatibility

What `@quartz-headless/core` and `@quartz-headless/primitives` are verified to work with, and how that was
verified. Every claim below is backed by a command you can run (see
[Reproduce](#reproduce-the-matrix)); anything not proven is listed under
[Known limitations](#known-limitations).

> Status: the 0.17 consumer gate is merged but **not accepted** — see `docs/releases/0.17-acceptance.md` and
> `docs/releases/0.19-acceptance.md` for the recorded results and the gate that remains open (manual
> screen-reader review). Genuine browser autofill was verified in Chrome in 0.19. The latest published
> version is `0.16.0`; the manifests on `main` are the prepared, **unpublished** `0.17.0` candidate (superseding the
> unpublished `0.16.1`), and the peer ranges below are what it declares (see `docs/releases/0.17.0-acceptance.md`; Angular 22 is verified
> as a clean `0.17.0` install, and published `0.16.0` peers Angular `^21` only).

## Published release: `0.16.0`

What `npm install` gives you today. Its evidence is narrower than the candidate's and none of the candidate matrix below applies to it.

| Angular | Result for published `0.16.0`                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 21.0    | **fails to compile** (Toast template arrow function needs 21.2), although the declared peer `^21.0.0` accepts it                |
| 21.1    | **unverified**                                                                                                                  |
| 21.2.0  | upgrade-scenario baseline: strict AOT, SSR, hydration, three engines ([0.28 record](releases/0.28-acceptance.md) §4)            |
| 21.2.25 | same baseline; also an independent browser probe (audit of 2026-12-03, not reproducible from this repository)                   |
| 22      | **fails to install** (`ERESOLVE`, peer `@angular/common@^21.0.0`; reproduced 2026-12-03 with `npm install --package-lock-only`) |

The upgrade scenario exercises one application, not every primitive: it is not a full consumer matrix. It also found two defects in `0.16.0` (nested Tree keyboard events, SSR ids).

## Candidate `0.17.0` (not published)

Overlay additions are tracked in the [0.35 candidate acceptance](releases/0.35-acceptance.md).

Everything from here on describes the candidate. It cannot be installed from the public registry.

### Supported versions

| Angular | Verified as                               | TypeScript | Node (official table)                 | RxJS                 |
| ------- | ----------------------------------------- | ---------- | ------------------------------------- | -------------------- |
| 21.2.0  | declared **minimum** (`angular-21.2-min`) | 5.9.3      | `^20.19.0 \|\| ^22.12.0 \|\| ^24.0.0` | `^6.5.3 \|\| ^7.4.0` |
| 21.2.25 | latest 21.2 (`angular-21.2`)              | 5.9.3      | same as above                         | same                 |
| 22.2.4  | Angular 22 (`angular-22`)                 | 6.0.3      | `^22.22.3 \|\| ^24.15.0 \|\| ^26.0.0` | same                 |

Source of truth for the Angular/Node/TypeScript/RxJS combinations:
<https://angular.dev/reference/versions>. The two Angular fixtures deliberately use different
TypeScript majors (Angular 21 requires `>=5.9 <6.0`, Angular 22 requires `>=6.0 <6.1`), each with its
own dependency tree and lockfile (`consumer/fixtures/*/package-lock.json`).

Declared peers (identical in Core and Primitives):

```json
"@angular/core": "^21.2.0 || ^22.0.0",
"@angular/common": "^21.2.0 || ^22.0.0",
"@angular/forms": "^21.2.0 || ^22.0.0"   // Primitives only, optional
"rxjs": "^7.8.0"
```

**Why `^21.2.0` and not `^21.0.0`.** Angular 21.0.0 was tried as the minimum and fails to build: the
Primitives `ToastContainerComponent` template uses an arrow function (`[dismissContext]="() => …"`), a
template syntax Angular added in 21.2. The error is raised when the Angular compiler links the installed
package (`Parser Error: Unexpected token ) … [() => toastService.dismiss(toast.id)]`). The peer range was
narrowed to the lowest version that passes the whole suite. Angular 21.1 was not tested and is not
claimed.

**Angular 22** is claimed only because the full Angular 22.2.4 consumer matrix passes (strict AOT,
production build, real SSR, hydration, interaction, accessibility). `@angular/forms` stays an optional
peer: the main `@quartz-headless/primitives` entry never imports it; only
`@quartz-headless/primitives/forms` does.

## What "verified" means

For every supported fixture the **installed packages** (real `npm pack` tarballs from `packages/*/dist`,
installed with `npm` into a throwaway project outside the pnpm workspace) are exercised by an Angular
standalone, zoneless application:

| Check                 | How                                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict AOT            | `@angular/build:application`, production, `strictTemplates`, `strictInjectionParameters`, extended diagnostics as errors, `skipLibCheck: false`                               |
| Detects bad templates | before the real build, an invalid binding is injected into a copy and the build **must fail** (`NG8002`/type error); the copy is reverted                                     |
| Public imports only   | the app imports `@quartz-headless/core`, `@quartz-headless/primitives`, `@quartz-headless/primitives/forms`; no path aliases, no `packages/*/src`, no workspace links         |
| Real SSR              | the Angular SSR server renders three+ routes; sequential and concurrent requests must produce byte-identical HTML (no cross-request state)                                    |
| Real hydration        | the server HTML is loaded in the browser; **no** console/page errors, **no** server-rendered interactive node replaced, **no** duplicate ids, **no** dangling ARIA references |
| Interaction           | real keyboard/pointer input in Chromium, Firefox and WebKit (Playwright 1.59: Chromium 147, Firefox 148, WebKit 26.4)                                                         |
| Accessibility         | axe-core 4.14 (WCAG 2 A/AA, 2.1 A/AA) on meaningful states, plus independent keyboard, focus-restoration and ARIA-relationship assertions                                     |
| No retries            | the consumer Playwright config uses `retries: 0`; a pass is a pass                                                                                                            |

The per-row inventory (which of the 46 Volt-parity rows runs on which page and spec) is generated into
`docs/releases/0.17-evidence-matrix.md`.

## Node

Quartz itself has no Node runtime requirement beyond what the Angular toolchain demands. CI runs the
consumer matrix on Node `20.19.0` (Angular 21.2.0), `24` (Angular 21.2) and `22` (Angular 22, asserted
`>=22.22.3`).

Two runtimes are kept apart (0.24, `scripts/toolchain.mjs`):

- **Repository tooling** (pnpm, Vite/Vitest/Analog, playground fixture generation, the consumer harness,
  the Playwright driver) runs on Node `^22.12.0 || >=24` — Node 22 in CI. The scripts refuse other versions.
- **The consumer** — `npm ci`, the tarball install, strict-AOT `ng build`, the negative compiler builds and
  the SSR server — runs on the cell's Node, passed explicitly:

```bash
pnpm verify:consumer:runtime -- --fixture angular-21.2-min \
  --consumer-node /path/to/node-v20.19.0/bin/node --expect-consumer-node 20.19.0
```

The harness checks that npm itself reports that Node and records both versions in
`consumer/results/<fixture>.json` (`node` = consumer, `toolchainNode` = harness). Before 0.24 the whole
harness ran on the cell's Node, so the Node 20.19.0 cell executed repository Vitest, which hits a
`require(esm)` race in Node 20.19.0 and failed before Angular compiled anything
(`docs/roadmap/0.24-release-readiness.md`). That was a tooling failure, not a Quartz/Node 20 incompatibility.
With `--consumer-node` the Node 20 and 24 cells can be reproduced locally (any Node version manager).

## Browsers

Verified in the latest Playwright builds of Chromium, Firefox and WebKit (desktop viewport plus resized
viewports for the responsive controls). Quartz adds no polyfills; browser support otherwise follows the
Angular "widely available" Baseline for the Angular version you use.

## SSR and hydration

- Quartz primitives do no DOM work at import time; browser-only work (overlay positioning, focus,
  scroll lock, timers, `matchMedia`) runs after render and is guarded by the injected `DOCUMENT`.
- **Generated ids are application-scoped.** Until 0.17, generated ids (`qz-radio-3`, `qz-select-trigger-2`,
  …) came from module-level counters shared by every Angular application in the same JavaScript realm — on
  a server, by every request. Identical requests rendered different ids (`qz-radio-3` then `qz-radio-7`),
  and the ids never matched what the client rendered. Ids now come from `QzIdGenerator`
  (`providedIn: 'root'`, per-prefix counters), so each request/application numbers from 1 and the
  server and client agree.
- **Form-field ids are yours.** `qzFormField` requires an explicit `id`; the label, description, error and
  control ids derive from it, so they are identical on server and client by construction.
- **Responsive controls settle after hydration.** The server has no viewport, so the Sidebar renders its
  desktop default. When hydrating on a mobile width the off-canvas sidebar now starts **closed** instead of
  opening an overlay with scroll lock on page load (found by the 0.17 hydration run).
- Do not use `ngSkipHydration` to hide a Quartz problem; the consumer app hydrates every page without it.

Required Angular setup for hydration with SSR:

```ts
provideZonelessChangeDetection(),
provideClientHydration(withEventReplay()),
```

and `security.allowedHosts` (Angular ≥ 21.2.x builders) or `NG_ALLOWED_HOSTS` so the SSR host check does
not silently fall back to client rendering.

## Zoneless

Quartz is zoneless-first (signals, `provideZonelessChangeDetection`). The consumer apps run without
`zone.js`. Reading non-signal state in a template (for example `form.controls.x.value`) does not
re-render under zoneless; expose it as a signal (`toSignal(control.valueChanges)`).

## Angular Forms

Optional. Import adapters from `@quartz-headless/primitives/forms` (`QUARTZ_FORMS`). Core and the main
Primitives entry load without `@angular/forms`.

## Bundle size

Measured on real consumer output with one toolchain and production settings; see
`docs/releases/0.17-bundle-size.md` and the guidance in the Doqs "Consumer testing" guide. Regression
budgets live in `consumer/bundle/budgets.json` and are enforced by `pnpm verify:bundle`.

## CLI source-copy

`quartz add` copies source from a **clone of this repository** (the CLI is not published as its own
package). Core pieces are self-contained; Primitives import `@quartz-headless/core` as a bare package,
so install it as a peer. Behaviour: preflight (nothing is written when anything is wrong), never
overwrites modified files without `--force`, repeatable (a second run is a no-op), rolls back on write
failure, exit codes `0/2/3/4/5/6/7`. Before writing it checks the project's Core (0.33): source copied from
`main` imports `QzIdGenerator`, which the published `0.16.0` Core lacks, so with `0.16.0` installed it refuses
with exit 7, writes nothing and points to the `v0.16.0` tag or the candidate tarballs; it never edits
`package.json` or installs anything. Verified by `pnpm verify:consumer:cli` — a fresh Angular app outside the
workspace: the refusal with npm Core `0.16.0`, the copy with the candidate Core, the published path (the
`v0.16.0` CLI and source with npm Core `0.16.0`, built), a destination path containing a space, strict AOT, and
a browser interaction in three engines.

## First install from the real artifacts (0.33)

`pnpm verify:adoption` installs the website's examples (`examples/manifest.json`), the three recipes and the
playground Component examples into a fresh application outside the workspace, from either the **published
packages on npm** (`--artifact published`, full or `--scenario core-only`) or the **candidate tarballs**
(`--artifact candidate`). It checks the lockfile integrity and the installed bytes, compiles with strict AOT and
SSR, asserts that candidate-only examples are rejected by `0.16.0`, and drives each flow in Chromium, Firefox and
WebKit, with per-version assertions for the documented behaviour differences. Run in CI by the `adoption` job;
it is evidence for the documentation, not a publish gate and not an adopter.

## Known limitations

- **Genuine browser autofill is verified in Chrome only** (0.19, `docs/releases/0.19-autofill-verification.md`):
  Chrome's own autofill engine filled a form in a throwaway profile (synthetic address, triggered through the
  DevTools `Autofill` domain, which Playwright's bundled Chromium lacks) and the directive detected it. Firefox and
  WebKit offer no automation hook and are **unverified**. `AutofillDirective` detection is best-effort and relies on
  `:-webkit-autofill` / `:autofill` triggering a CSS animation; do not assume every browser or credential manager
  emits an observable event.
- **Physical IME and real clipboard (Firefox/WebKit).** InputOTP composition is verified with synthetic
  composition events and paste with a synthetic `ClipboardEvent` (plus a real Ctrl/Cmd+V in Chromium).
  A physical input method and an OS-clipboard paste in Firefox/WebKit are manual-pending.
- **Screen readers.** No real screen-reader pass has been executed; axe and keyboard assertions are not a
  substitute. The manual matrix is in `docs/releases/0.17-manual-a11y.md` and is **pending**.
- **Touch input** is not exercised (desktop pointer and keyboard only); Resizable pointer capture is verified with a mouse.
- **Angular 21.0 / 21.1** are not supported by the candidate (21.0 fails to build, 21.1 untested).
- **Directory pickers** only set `webkitdirectory`; directory contents are never traversed or read, and
  there is no upload or file-content validation.
- Node 20 and 24 cells are reproducible locally only with a separately installed Node binary passed as
  `--consumer-node`; without one they remain CI evidence.

## Reproduce the matrix

```bash
pnpm install --frozen-lockfile
pnpm build:lib

# One fixture, all three engines (each cell: npm ci from the fixture lockfile, install tarballs,
# negative AOT check, production build, SSR server, Playwright):
pnpm verify:consumer:runtime -- --fixture angular-21.2-min
pnpm verify:consumer:runtime -- --fixture angular-21.2
pnpm verify:consumer:runtime -- --fixture angular-22

pnpm verify:consumer:cli        # CLI source-copy consumer (published-Core refusal, candidate, v0.16.0 path)
pnpm verify:adoption -- --artifact published --scenario full       # website examples on npm 0.16.0
pnpm verify:adoption -- --artifact published --scenario core-only  # Core alone
pnpm verify:adoption -- --artifact candidate --scenario full       # candidate tarballs
pnpm verify:bundle              # bundle budgets (add --report --write-budgets via node to regenerate)
pnpm verify:evidence            # parity rows <-> consumer tests
```

Fixtures live in `consumer/fixtures/<name>/package.json` (exact versions) with their own
`package-lock.json`; to move a fixture to another Angular patch, edit the versions and run the runner with
`--update-lock`.

The [0.36 acceptance record](releases/0.36-acceptance.md) tracks the candidate-only virtual
selection and Toast retention contracts, the installed-package verification and the artifact hashes.
