---
title: CLI source-copy
description: What `quartz add` copies, where it puts it, and the guarantees it makes before touching your files.
group: Guides
order: 19
---

`quartz add` copies Quartz **source** from a clone of this repository into your project. It is not published as a package.

```bash
git clone https://github.com/Andersseen/quartz.git && cd quartz && pnpm install
pnpm quartz add accordion dialog resizable --output "../my-app/src/app/quartz"
```

## Destination and dependencies

- Each piece lands in `<output>/<name>/`, flat. Without `--output` the CLI uses the first existing of `src/lib/components`, `src/app/lib/components`, `src/app/components`.
- **Core** pieces are self-contained; the CLI also copies the Core folders they import (for example `splitter` brings `directionality`).
- **Primitives** import `@quartz-headless/core` as a bare package, so your project must have a Core that exports what the copied source imports. The CLI checks this before writing (see below). Mixing copied Core and installed Core is fine as long as you do not pass objects between the two copies.
- Paths with spaces work.

## Which source you copy

The CLI copies the source of the checkout you run it from. `main` holds the unpublished `0.17.0` candidate, whose Primitives import `QzIdGenerator` from Core. The published `@quartz-headless/core@0.16.0` does not export it, so that source does not compile against it.

> [!IMPORTANT]
> **Unreleased: 0.17.0 candidate only.** Primitives copied from `main` need the `0.17.0` candidate Core (`QzIdGenerator`). To work with the published `0.16.0`, copy from the `v0.16.0` tag.

Before writing anything, `quartz add` reads the `@quartz-headless/core` your project has (installed in `node_modules`, else declared in `package.json`) and compares it with what the copied Primitives import:

| Your project has                     | Copied from `main`                                           | Result   |
| ------------------------------------ | ------------------------------------------------------------ | -------- |
| No Core                              | Copies, then tells you which Core the source needs           | Exit `0` |
| Core `0.16.0` (published)            | Lists the pieces that import `QzIdGenerator`, writes nothing | Exit `7` |
| The `0.17.0` candidate Core tarball  | Copies and reports the match                                 | Exit `0` |
| A spec it cannot read (`file:`, tag) | Copies with a warning that the Core could not be checked     | Exit `0` |
| Core-only pieces                     | Copied with their Core siblings; no installed Core needed    | Exit `0` |

On exit `7` you have two ways forward, and the CLI prints both:

- **Stay on the published version:** check out the release tag and copy from there, with the matching Core from npm:

  ```bash
  git checkout v0.16.0
  pnpm quartz add accordion dialog --output "../my-app/src/app/quartz"
  npm install @quartz-headless/core@0.16.0   # in your project
  ```

- **Evaluate the candidate:** install the verified `0.17.0` Core candidate tarball (and the Primitives one too if you also use npm Primitives; never mix versions). See [Evaluating the candidate](/docs/reference/versions#evaluating-the-candidate). `0.17.0` is not on npm.

Never get past the check with `--force` or `--legacy-peer-deps` on npm, or by editing the peer range. The CLI never edits your `package.json` and never installs anything; `--dry-run` reports the same refusal.

## Safeguards

| Behaviour           | Detail                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Preflight           | The whole plan (unknown names, missing sources, conflicting files) is checked before anything is written. |
| No silent overwrite | A destination file that differs from the Quartz source stops the run (exit 4). Pass `--force` to replace. |
| Repeatable          | Files already identical are reported as up to date; running twice is a successful no-op.                  |
| No partial installs | A write failure rolls back every file and directory the run created (exit 6).                             |
| `--dry-run`         | Prints the plan and writes nothing.                                                                       |

Exit codes: `0` ok · `2` usage (bad or missing flag value, unknown option) · `3` unknown component (with suggestions) · `4` destination conflict · `5` registry source missing · `6` filesystem error · `7` the installed `@quartz-headless/core` does not export what the copied source imports.

There is no updater: re-run with `--force` to take a newer copy, after checking your own edits.
