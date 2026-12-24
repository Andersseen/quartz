---
title: Upgrading to 0.21
description: What changes in 0.21 - published types that keep null, overlay content that stays inside its panel and calendars that keep the focus.
group: Migration
order: 952
---

0.21.0 has **no new API and no runtime break**. It fixes the published types, overlays and calendars. Upgrade Core and Primitives together.

```bash
npm install @quartz-headless/core@0.21.0 @quartz-headless/primitives@0.21.0
```

## Types that keep null

Until 0.20.0 the published `.d.ts` files dropped `| null` and `| undefined` from 119 public members. Now they match the source: `DatePickerDirective.date` is `ModelSignal<Date | null>`, not `ModelSignal<Date>`. The values at runtime are the same. This only affects projects that use `strictNullChecks`.

**Writing is easier.** `[min]="null"`, or `[value]="null"` in Progress, compile without casts. Remove any `$any(...)` or `as` you added for this.

**Reading can report new errors**, always where the value could already be `null`:

```ts
// 0.20: compiled, and could throw
select.activeOption().id;

// 0.21
select.activeOption()?.id;
```

Handlers of `valueChange`, `valueChangeCommitted` and `selected` receive `T | null`:

```ts
// 0.20
save(value: string) {}

// 0.21
save(value: string | null) {}
```

Two-way bindings to a signal without `null` still compile, but the directive can write `null` to them.

## Behaviour to check

| Area                                                              | Before (0.20.0)                                            | Now                         | Action                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------- | --------------------------------------------- |
| Root `@if`, `@for`, `@switch`, text or SVG in an overlay template | Content rendered after opening appeared outside the panel. | It stays inside the panel.  | Remove a wrapper element added only for this. |
| Calendar keys that change the month                               | The focus could be lost to the page.                       | The focus stays on the day. | Remove code that restores the focus.          |
| Clicking a day of another month                                   | The month changed on press and the click could be lost.    | It changes on click.        | None.                                         |
