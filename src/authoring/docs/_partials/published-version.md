## Compatibility by version

| Version | npm | Angular |
| --- | --- | --- |
| `0.20.0` | Published | Angular 21.2 and 22 (declared peers; the 0.20.0 tarballs were verified against 21.2.0, 21.2.25 and 22.2.4 by the guarded release) |
| `0.21.0` | Not published yet | Angular 21.2 and 22 (declared peers) |

See [Versions and availability](/docs/reference/versions) for the differences between these docs and
the release on npm.

## Requirements (0.20.0)

| Requirement | Version |
| --- | --- |
| Angular | see the table above; zoneless and standalone |
| `@quartz-headless/primitives` → `@quartz-headless/core` | same minor (`0.20.x` with `0.20.x`) |
| `@angular/forms` | optional, only for `@quartz-headless/primitives/forms` |

## npm package mode

```bash
pnpm add @quartz-headless/core@0.20.0 @quartz-headless/primitives@0.20.0
# or only the infrastructure layer:
pnpm add @quartz-headless/core@0.20.0
```
