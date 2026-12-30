---
title: Packages and versions
description: Published packages, entry points, peer dependencies and the lockstep version policy.
group: Reference
order: 900
---

| Entry point                         | Package                       | Notes                                                  |
| ----------------------------------- | ----------------------------- | ------------------------------------------------------ |
| `@quartz-headless/core`             | `@quartz-headless/core`       | Infrastructure; no Primitives/Forms imports            |
| `@quartz-headless/primitives`       | `@quartz-headless/primitives` | Peers on `@quartz-headless/core@^<same minor>`         |
| `@quartz-headless/primitives/forms` | `@quartz-headless/primitives` | Optional `@angular/forms` peer; Angular Forms adapters |

Both packages are released together with the same version number. Install them at the same version; [Versions and availability](/docs/reference/versions) says which one is current.

## API reference

The [API reference](/docs/reference/api) has one page for each public class, directive, function and type of the three entry points.

Behavioural contracts that the signatures cannot express (keyboard, ARIA, forms semantics) are documented on each component page and in the [guides](/docs/guides/accessibility).
