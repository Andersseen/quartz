# Beta adoption kit

For the operators of the two independent consumer integrations required by `docs/roadmap/1.0-validation.md` (V1-REL-02). **Nothing in this
kit has been executed by a real consumer.** No beta version exists yet (`1.0.0-beta.N` is not published); until it does, use the exact version the
beta announcement names. The Quartz demo, the in-repo `consumer/` fixture and the 0.33 first-install harness (`pnpm verify:adoption`) do **not** count as adopters.

> **Status (0.33, 2026-12-10).** Latest published: `0.16.0`. Candidate: `0.17.0`, **not on npm**. No beta, no adopter, no accepted
> integration. The documentation site is built from `main` and marks what `0.16.0` lacks ("Unreleased: 0.17.0 candidate only.") and what
> behaves differently in it ("Differs in the published 0.16.0."); the full list is `/docs/reference/versions`.

## Ground rules

- Install **only published npm artifacts**: no path/`tsconfig` aliases to Quartz sources, no `workspace:`/`file:` links, no local patches to Quartz.
  If you need a patch, that is a finding (file it), not a workaround to keep silently.
- Use your real application and your real styling. Record what you changed in _your_ code to integrate.
- Do not report an integration as accepted unless you, the operator, accept it. Acceptance is recorded in the feedback template below.

## Requirements

| Item       | Requirement                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Angular    | `^21.2.0 \|\| ^22.0.0` (21.0 does not build; 21.1 untested). Standalone, zoneless-compatible                                    |
| Node       | The Node range of your Angular version (21.2: `^20.19.0 \|\| ^22.12.0 \|\| ^24.0.0`; 22: `^22.22.3 \|\| ^24.15.0 \|\| ^26.0.0`) |
| TypeScript | Whatever your Angular version requires (verified: 5.9.3 with Angular 21.2, 6.0.3 with Angular 22)                               |
| RxJS       | `^7.8.0`                                                                                                                        |
| Peers      | `@quartz-headless/primitives` peers `@quartz-headless/core` at the **same** version line; `@angular/forms` is optional          |

Compatibility evidence and its limits: `docs/compatibility.md`.

## Install

```bash
npm install --save-exact @quartz-headless/core@<beta> @quartz-headless/primitives@<beta>
# Forms adapters are in the secondary entry point; @angular/forms must already be installed
```

Until a beta exists, an early integration can only use the published `0.16.0` (Angular 21.2 only) or the verified `0.17.0` candidate
tarballs (`pnpm release:candidate`, then install **both** files). Never mix a candidate with `0.16.0`, and never use `--force` or
`--legacy-peer-deps`. Start from the examples on the website: each is the file the first-install check compiles and drives against both.

```ts
import { DialogService, SelectDirective } from '@quartz-headless/primitives';
import { SelectControlDirective } from '@quartz-headless/primitives/forms'; // optional
```

Import only from the package roots and `@quartz-headless/primitives/forms`. Deep imports are unsupported.

Optional Forms setup: add the adapter directive from `@quartz-headless/primitives/forms` to a component that uses `formControlName`/`ngModel`
on a Quartz control; guide: `src/content/docs/guides/angular-forms.md`.

## SSR and hydration guidance

- Primitives are SSR-safe: no DOM access at import or construction time. In the `0.17.0` candidate ids are application-scoped (`QzIdGenerator`), so concurrent requests render identical HTML; `0.16.0` uses module counters (ids differ between requests and after hydration).
- Overlays, toasts and similar surfaces appear only after hydration. Do not rely on them in the server HTML.
- Do not add `ngSkipHydration` to work around a Quartz mismatch: report it.
- Guide: `src/content/docs/guides/ssr-and-lifecycle.md`. Reference app: `consumer/app` (read it, do not depend on it).

## Public API expectations

The API is a **freeze candidate, not frozen** (`docs/api/FREEZE_POLICY.md`). During beta, expect: bug fixes, accessibility corrections that keep contracts, and
additive API with a CHANGELOG entry. A breaking change needs a maintainer decision, a migration note and a new beta. Inspect the surface in
`docs/api/API_INVENTORY.md`.

## Consumer A — CRUD / forms application

A real CRUD application with: **Select, Checkbox, RadioGroup, Switch**, validation (required, async), **Dialog** (create/edit/confirm delete), **Menu** (row actions),
**Toast** (save/undo feedback), and your own CSS (native or custom).

Workflow 1 — create/edit with validation

1. Open a Dialog from a toolbar button; confirm focus enters it and returns to the opener on close (also Escape).
2. Fill a form built from Select/Checkbox/RadioGroup/Switch bound with Angular Forms; submit empty and confirm errors appear and are announced once.
3. Save; confirm a Toast confirms it and that its Undo action works.

Workflow 2 — row actions

1. Open a row's Menu with the keyboard; choose "Delete"; confirm the confirm-Dialog; confirm focus lands somewhere sensible afterwards.
2. Disable controls conditionally (`disabled` form state) and confirm the visual and keyboard behaviour.

## Consumer B — SSR application

An independent SSR + hydrated application with **Tabs, Accordion, responsive navigation (Sidebar/NavigationMenu), overlays**, served to multiple concurrent requests.

Workflow 1 — server render and hydrate

1. Request each route several times, sequentially and concurrently; compare HTML (ids must match across requests).
2. Load in a browser with the console open; confirm no hydration errors, no replaced nodes, no duplicate ids.

Workflow 2 — client behaviour after hydration

1. Use Tabs and Accordion by keyboard; open/close responsive navigation at desktop and phone width (hydrate at phone width too).
2. Open overlays after hydration; navigate client-side between routes and back.

## Known limitations (as of 0.33)

- Manual screen-reader verification is **pending** (maintainer gate; `docs/releases/0.17-manual-a11y.md` and the 0.31/0.32 review records). Automated axe, keyboard and DOM checks are not a substitute.
- Genuine autofill is verified in Chrome only (`docs/releases/0.19-autofill-verification.md`); Firefox/Safari unverified.
- Touch input, physical IME and OS-clipboard paste in Firefox/WebKit are not exercised.
- `0.16.0`: Angular 21.2 only (21.0 does not build, 22 does not install). `0.17.0` candidate: Angular 21.2 and 22, unpublished. See `docs/compatibility.md`.
- CLI source copied from `main` needs the candidate Core; with `0.16.0` installed the CLI refuses with exit code 7. Copy from tag `v0.16.0` to stay on the published version.
- The API is a freeze candidate, **not frozen**.

## Volt integration handoff checklist

Volt UI is the first intended consumer. This checklist is for whoever integrates Quartz **in the Volt repository**; nothing here has been run
there, and this repository does not modify Volt. Scope it to one bounded change: one Volt branch, one PR.

1. **Pick the version.** `0.16.0` from npm if Volt is on Angular 21.2 and needs none of the items on `/docs/reference/versions`;
   otherwise wait for `0.17.0` on npm, or evaluate the candidate tarballs on a throwaway branch only (never merge a tarball dependency).
2. **Install, do not link.** `npm install --save-exact` both packages; no `paths` alias to a Quartz checkout, no `file:`/`workspace:`, no patches.
   `npm ls @quartz-headless/core @quartz-headless/primitives` must be clean.
3. **Map components.** Use the Volt rows in `docs/api/volt-parity.md` (V = covered, N = not planned). Port one component family at a time,
   starting with a leaf (Switch or Checkbox), then Select, Dialog, Toast.
4. **Keep Volt's styling.** Quartz renders no CSS: map Volt classes onto the `data-qz-*` state attributes and the documented CSS hooks.
5. **Strict build.** `ng build` with AOT and `strictTemplates`, and SSR if Volt uses it, must pass without new suppressions.
6. **Behaviour checks per ported family.** Keyboard, focus return, Escape and outside dismissal, Forms value contract (writeValue silent,
   one `onChange` per user action, touched on blur), and the version-specific items on `/docs/reference/versions` for the chosen version.
7. **Record.** Fill in the Consumer integration report below, including what Volt's own code had to change. File each Quartz defect as an issue.
8. **Stop conditions.** A needed patch to Quartz, a deep import, a peer-range override or a hydration workaround is a finding: stop and report it.

Volt does not count as the second independent consumer (below), and its integration is not "accepted" until its operator says so in the report.

## Second independent consumer — acceptance criteria

V1-REL-02 needs two independent consumers. The second one is accepted only when **all** of these hold, as recorded by its operator:

- Independent: a real application not maintained by the Quartz maintainer, not Volt, not the demo, not `consumer/`, not a harness.
- Installed from npm, exact versions, published artifacts only; `npm ls` clean; no aliases, `file:` links, patches or `--force`/`--legacy-peer-deps`.
- Supported configuration: Angular `^21.2.0 || ^22.0.0` (as allowed by the installed version's peers), strict AOT; SSR if the application uses it.
- Covers at least one of the workflow sets above (Consumer A or Consumer B) end to end, with each workflow's outcome recorded.
- At least two weeks of real use, with the dates recorded.
- No open P0 or P1 found by that consumer (P2/P3 listed with workarounds).
- Operator acceptance recorded as ACCEPTED in the integration report, with the operator's name or handle. The maintainer cannot record it on their behalf.

## Reproduction instructions (for every report)

State: Quartz versions (exact), Angular/Node/TypeScript versions, browser + version, SSR or client-only, minimal steps, expected vs actual, console output, and
whether it reproduces in `consumer/` (`pnpm review:manual` serves it) or the docs site. A failing minimal component is preferred over a description.

## Issue severity

| Level | Meaning                                                                                                | Release effect                             |
| ----- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| P0    | Data loss, crash, security issue, or unusable in a supported configuration                             | blocks the next beta and RC                |
| P1    | A documented contract is broken (keyboard, focus, ARIA, SSR/hydration, Forms value) with no workaround | fix + regression before RC                 |
| P2    | Defect with a reasonable workaround, or a cosmetic/documentation problem                               | backlog, unless it breaks a stable promise |
| P3    | Enhancement or question                                                                                | after 1.0                                  |

## Upgrade and rollback

- Upgrade Core and Primitives **together** to the same version; check the CHANGELOG and `src/content/docs/migration/` first.
- Pin exact beta versions (no `^`) while evaluating: `npm install --save-exact`.
- Roll back by reinstalling the previous exact pair (`npm install --save-exact @quartz-headless/core@<prev> @quartz-headless/primitives@<prev>`) and reverting only your
  own code changes; the latest stable-channel version is `0.16.0` until a newer one is published. Do not mix versions between the two packages.

## Feedback template

Copy into an issue or send to the maintainer. Leave fields you did not test as "not tested".

```markdown
## Consumer integration report

- Consumer: A (CRUD/forms) | B (SSR) | Operator:
- Project: (name or "private"), real application: yes/no
- Quartz versions: core= primitives= (installed from npm: yes/no; any local patch/alias: none/describe)
- Angular= Node= TypeScript= Browser(s)=
- Components used:
- Workflows run: A1 A2 / B1 B2 — outcome of each (PASS / FAIL / not tested)
- Integration difficulty (1 easy – 5 hard) and why:
- Defects (each with severity P0–P3, repro, workaround):
- API gaps or surprises:
- Accessibility observations (with the assistive tech and version, if used):
- Operator acceptance: ACCEPTED | NOT ACCEPTED | PENDING — reason:
- Date of use (target: two weeks of real use):
```
