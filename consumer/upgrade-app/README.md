# Upgrade consumer (0.28)

A small Angular application that uses only public APIs available in the **published** `@quartz-headless/*@0.16.0`.
`scripts/consumer/upgrade.mjs` installs 0.16.0 from the npm registry, builds and drives it, applies only the steps listed in
`consumer/upgrade/migration.json` (each one maps to a section of the migration guide), upgrades Core and Primitives
together to the candidate tarballs, then builds (strict AOT) and drives it again, plus SSR and hydration.

The shell (Angular config, server, tsconfig) comes from `consumer/app`; this folder overlays `src/app`, `src/styles.css`
and the behaviour spec in `consumer/e2e-upgrade`.

This is an internal upgrade verification, not an independent external beta adopter.
