---
title: Installation
description: Install Quartz Headless from npm, or copy the source into your project with the CLI.
group: Getting started
order: 1
---

Quartz ships as two npm packages and, optionally, as copy-the-source files. Pick **one** mode per piece; both can coexist in a project.

## Compatibility by version

| Version                                | Install from npm | Angular peers declared | Tested on                  |
| -------------------------------------- | ---------------- | ---------------------- | -------------------------- |
| `0.16.0` (latest published)            | yes              | `^21.0.0`              | 21.2.0 and 21.2.25         |
| `0.17.0` (candidate, **not** released) | **no**           | `^21.2.0 \|\| ^22.0.0` | 21.2.0, 21.2.25 and 22.2.4 |

For `0.16.0`: Angular 21.0 fails to compile (the Toast template needs 21.2), 21.1 is unverified, and Angular 22 fails with `ERESOLVE`. Do not force it with `--force` or `--legacy-peer-deps`. Angular 22 users have to wait for `0.17.0`.

The rest of this documentation is built from `main`, so it can describe behaviour that only the candidate has. Every such place is marked: **Unreleased: 0.17.0 candidate only** for APIs that `0.16.0` does not export, and **Differs in the published 0.16.0** for behaviour that changed. The version bar at the top of each page lists them, and [Versions and availability](/docs/reference/versions) has the full list. See also the [upgrade guide](/docs/migration/upgrading-to-0-17).

## Requirements (0.16.0)

| Requirement                                             | Version                                                  |
| ------------------------------------------------------- | -------------------------------------------------------- |
| Angular                                                 | 21.2 (zoneless, standalone)                              |
| `@quartz-headless/primitives` → `@quartz-headless/core` | same minor (`primitives@0.16.0` peers on `core@^0.16.0`) |
| `@angular/forms`                                        | optional, only for `@quartz-headless/primitives/forms`   |

## npm package mode

```bash
pnpm add @quartz-headless/core@0.16.0 @quartz-headless/primitives@0.16.0
# or only the infrastructure layer:
pnpm add @quartz-headless/core@0.16.0
```

The two packages version in lockstep. `@quartz-headless/core` has no Angular Forms or Primitives dependency; `@quartz-headless/primitives` declares Core as a real `peerDependency`, so install both.

### Core only

Core is usable without Primitives and without `@angular/forms`. This popover uses only `OverlayTriggerDirective`; it is compiled and driven in a project that has nothing but `@quartz-headless/core@0.16.0` installed:

::source{file="examples/core/filters-popover.ts" title="filters-popover.ts"}

### Evaluating the 0.17.0 candidate

`0.17.0` is not on npm. To evaluate it, build the candidate tarballs from a verified commit and install **both** files. Never mix a candidate Primitives with the published Core, and never install it with `--force` or `--legacy-peer-deps`. The steps are on [Versions and availability](/docs/reference/versions#evaluating-the-candidate).

Quartz targets zoneless change detection:

```ts
import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';

export const appConfig: ApplicationConfig = {
  providers: [provideZonelessChangeDetection()],
};
```

## CLI source-copy mode

The CLI copies raw TypeScript from this repository into your project so you own and can edit it. It copies what is on the branch you cloned (`main` holds the unpublished candidate), not the published `0.16.0` sources.

```bash
git clone https://github.com/Andersseen/quartz.git
cd quartz && pnpm install

pnpm quartz list                    # everything available
pnpm quartz add overlay             # one Core piece (+ the Core siblings it needs)
pnpm quartz add dialog select       # several at once
pnpm quartz add toast --output src/app/ui
```

- **Core** pieces are pure copy-source with zero npm dependencies; siblings they need are copied too.
- **Primitives** depend on `@quartz-headless/core` as an installed package. `quartz add select` copies only `select/` and checks the Core your project has. Source copied from `main` needs the `0.17.0` candidate Core: with the published `0.16.0` Core installed, the CLI refuses (exit code 7), writes nothing and explains both ways forward. To use the published version, copy from the `v0.16.0` tag instead. See [Which source you copy](/docs/guides/cli#which-source-you-copy).
- The CLI never edits your `package.json` and never installs anything.
- The CLI does not distribute the optional Forms entry point (`@quartz-headless/primitives/forms`); use the npm package for Angular Forms adapters.

> [!NOTE]
> The unscoped `quartz-headless` package is frozen at its last release. New work ships in the two scoped packages.

## Next

- [Quick start](/docs/getting-started/quick-start)
- [Core versus Primitives](/docs/guides/core-vs-primitives)
