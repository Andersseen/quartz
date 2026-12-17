---
title: Combobox
description: 'An editable WAI-ARIA combobox with input-owned focus, active-descendant suggestions, filtering and Overlay positioning.'
group: Primitives
order: 108
---

## At a glance

- **Editable** — Input text stays separate from committed value
- **Focused** — DOM focus remains on the input while options activate
- **Async Safe** — Options can be replaced while the popup is open
- **Headless** — Projection keeps suggestion markup fully owned by you

## Imports

```ts
import {
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  ComboboxGroupDirective,
  ComboboxGroupLabelDirective,
  ComboboxSeparatorDirective,
  createLatestRequest,
} from '@quartz-headless/primitives';
import { ComboboxControlDirective } from '@quartz-headless/primitives/forms';
```

These imports exist in the `0.16.0`. The result announcement (`ComboboxStatusDirective`, below) is newer.

::playground[quartz-combobox]

## Complete example

A filtering combobox with keyboard commit. It compiles against, and is driven in all three browser engines with, both the `0.16.0` packages and the `0.17.0` release:

::source{file="examples/combobox/fruit-combobox.ts" title="fruit-combobox.ts"}

## Query versus value

The text in the input (`inputValue`) is a **query**; the selection (`value` / `values`) is what the user committed. They are separate on purpose:

- Typing changes the query, filters the options (unless `[filter]="null"`) and emits `queryChanged` — it does not change the selection.
- Choosing an option commits it: single mode sets `value` and writes its label into the input; multiple mode toggles it in `values`, clears the query and keeps the popup open.
- Editing the text of a selected value clears the selection (reported once through `valueChangeCommitted(null)`). The text and caret you typed are kept: the selection is dropped, the input is never rewritten. With `allowFreeform` (single), the typed text is committed on blur or Tab.
- `allowDeselect` (single): choosing the selected option again clears it.
- `closeOnSelect` defaults to `true` for single and `false` for multiple.

> **Differs in the published 0.17.0.** In 0.17.0 the input is rewritten to the empty label right after the selection is dropped, replacing what was typed and moving the caret. A consumer had to restore the text itself; that workaround can be removed once this version is installed.

## Anchoring the popup to a compound field

By default the popup is positioned against, and (with `matchAnchorWidth`) sized from, the `<input>`. When the visual field is larger than the input (an icon, chips, a clear or toggle button), name the field as the anchor. The input stays the semantic combobox; the anchor is purely geometric.

> **Unreleased: 0.19.0 development only.** `qzComboboxAnchor` and `ComboboxDirective.overlayAnchor` do not exist in the published 0.17.0.

```html
<div qzCombobox [options]="cities">
  <div qzComboboxAnchor class="field">
    <span aria-hidden="true">🔎</span>
    <input qzComboboxInput aria-label="City" />
    <button qzComboboxTrigger type="button">▾</button>
  </div>
  <ng-template qzComboboxContent> … </ng-template>
</div>
```

- `qzComboboxAnchor` (on the wrapper) or `[overlayAnchor]="element"` (an element or `ElementRef`, same name as `qzPopoverTrigger`'s). `overlayAnchor` takes precedence over `qzComboboxAnchor`, which takes precedence over the input.
- Placement, `offset`, `flip`, `matchAnchorWidth`, RTL (`bottom-start` follows the anchor's writing direction) and `overlayOptions.portalContainer` apply to the anchor. A press inside the anchor does not dismiss the popup.
- Changing `overlayAnchor` while open moves the popup; the overlay already follows size changes of the anchor, scrolling and window resizes.
- No offsets to compute: remove any code that measures the field and shifts the popup.

::source{file="examples/combobox/city-field-anchor.ts" title="city-field-anchor.ts"}

## IME composition

While an IME composition is active (`compositionstart` … `compositionend`, or `isComposing` input events, or Safari's keyCode 229 Enter) the query is neither filtered, committed nor rewritten, and Enter belongs to the IME. The final text is applied once on `compositionend`.

## Remote results

Quartz does not fetch. You own the request and pass results through `[options]` (use `[filter]="null"` when the server filters). For a sound integration use `createLatestRequest()` inside an injection context:

```ts
private readonly latest = createLatestRequest();
readonly results = signal<string[]>([]);
readonly loading = signal(false);

async search(query: string) {
  this.loading.set(true);
  const rows = await this.latest.run((signal) =>
    fetch(`/api/cities?q=${encodeURIComponent(query)}`, { signal }).then((r) => r.json()),
  );
  if (rows === undefined) return; // superseded or cancelled: a newer request owns `loading`
  this.results.set(rows);
  this.loading.set(false);
}
```

```html
<div
  qzCombobox
  #c="qzCombobox"
  [options]="results()"
  [filter]="null"
  [loading]="loading()"
  (queryChanged)="search($event)"
></div>
```

`run()` aborts the previous request (its `AbortSignal` fires) and discards its result even if the task ignores the signal; the in-flight request is aborted when the owner is destroyed. Quartz can only cancel work you start through it.

## Status and states

`status()` is `'loading' | 'empty' | 'results'`; the listbox carries `aria-busy`, `data-qz-loading` and `data-qz-empty`. Render your own "No results" and "Loading" rows from `status()`.

## Announcing results

> [!IMPORTANT]
> `ComboboxStatusDirective` (`qzComboboxStatus`) and `ComboboxDirective.optionCount()` are not in the `0.16.0`: importing them fails to compile there (`TS2724`). Everything above this section works with `0.16.0`. See [Versions and availability](/docs/reference/versions).

```ts
// Available since 0.17.0
import { ComboboxStatusDirective } from '@quartz-headless/primitives';
```

`optionCount()` is the number of options currently rendered in the open popup (it also counts template-driven options and any slicing you apply).

Screen-reader users do not see the list shrink as they type. Add one `qzComboboxStatus` element inside `[qzCombobox]` and write the words yourself; Quartz decides **when** it changes, you decide **what** it says (so it stays localizable):

```html
<div qzCombobox #c="qzCombobox" [options]="results()" [filter]="null" [loading]="loading()">
  <input qzComboboxInput aria-label="City" />
  <p qzComboboxStatus #s="qzComboboxStatus" class="sr-only">
    @switch (s.status()) { @case ('loading') { Searching cities… } @case ('empty') { No cities found
    } @case ('results') { {{ s.count() }} {{ s.count() === 1 ? 'city' : 'cities' }} available } }
  </p>
  <ng-template qzComboboxContent>…</ng-template>
</div>
```

What `qzComboboxStatus` guarantees (and the unit, browser and installed-package tests check):

- The host is `role="status"`, `aria-live="polite"`, `aria-atomic="true"`. Keep it **outside** the `qzComboboxContent` template: it must exist before it changes, and the popup is created on open.
- `status()` / `count()` publish a **settled** snapshot `delay` ms (default `300`) after the last change, so rapid typing and asynchronous replacements produce one update, and a fetch that finishes inside that window is never announced as "loading".
- Identical snapshots are not republished: the same count for a new query, or an equal replacement list, announces nothing.
- Nothing is published during IME composition; the result is published once it ends.
- `status()` is `null` while the popup is closed (render nothing), so committing a value or pressing Escape never announces a count.
- It never moves focus and never changes `aria-activedescendant`; the listbox gets no `aria-live`, so active options are not re-read.
- In `multiple` mode a toggle that clears the query restores the full list, and that new count is announced once.

The complete candidate example, compiled and driven against the candidate tarballs (and proven to be rejected by `0.16.0`):

::source{file="examples/combobox/city-combobox-status.ts" title="city-combobox-status.ts"}

Use your i18n tool for the text (`$localize`, ICU plurals or a pipe); `sr-only` is your own visually-hidden class. These tests prove the DOM changes, not what a given screen reader speaks — that is the manual matrix (row 5).

## ARIA and keyboard

The input has `role="combobox"`, `aria-expanded`, `aria-autocomplete`, and `aria-controls` / `aria-activedescendant` only while the popup exists (no dangling references). DOM focus stays on the input. ArrowDown/ArrowUp open and move; Enter commits the active option; Escape closes (and restores the committed text); Tab closes and commits a freeform value. A disabled combobox is natively disabled.

> **Differs in the published 0.17.0.** The candidate names a text trigger from its visible text. Published 0.17.0 uses the default Toggle suggestions name.

The optional `qzComboboxTrigger` button is out of the tab order (`tabindex="-1"`). When it has visible text, that text is its accessible name, so speech-input users can say what they see (WCAG 2.5.3 Label in Name); an icon-only trigger is named "Toggle suggestions". Pass `ariaLabel` to choose the name, and start it with the visible text. In `0.16.0` every trigger was named "Toggle suggestions" by default.

## Forms

`ComboboxControlDirective` (`@quartz-headless/primitives/forms`): the form value is the committed selection (array for `multiple`), never the text. `writeValue` is silent, `reset()` clears selection and text, `onChange` fires once per user commit, touched on blur. See [Angular Forms adapters](/docs/guides/angular-forms).

## Limitations

No virtualization, no automatic fetching, no built-in announcement text (see [Announcing results](#announcing-results)) and no chips UI (render selected `values` yourself). Typeahead in the input is the query itself. Backspace on an empty multiple input does not remove the last value.

## Live examples

::demo[combobox]

## Code

### Static options

```ts
import {
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxContentDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
} from '@quartz-headless/primitives';

fruits = ['Apple', 'Apricot', 'Banana', 'Grape'];
selected = signal<string | null>(null);

<div qzCombobox #combo="qzCombobox" [content]="content" [options]="fruits" [(value)]="selected">
  <input qzComboboxInput aria-label="Fruit" />

  <ng-template #content qzComboboxContent>
    <ul qzComboboxListbox>
      @for (fruit of combo.filteredOptions(); track fruit) {
        <li [qzComboboxOption]="fruit">{{ fruit }}</li>
      }
    </ul>
  </ng-template>
</div>
```

### Object values

```ts
users = signal([
  { id: 1, name: 'Ada Lovelace', role: 'Computing pioneer' },
  { id: 2, name: 'Grace Hopper', role: 'Compiler pioneer' },
]);

displayUser = (user: User) => user.name;
compareUsers = (a: User, b: User) => a.id === b.id;

<div
  qzCombobox
  #combo="qzCombobox"
  [content]="content"
  [options]="users()"
  [displayWith]="displayUser"
  [compareWith]="compareUsers"
  [(value)]="selectedUser">
  <input qzComboboxInput aria-label="User" />

  <ng-template #content qzComboboxContent>
    <div qzComboboxListbox>
      @for (user of combo.filteredOptions(); track user.id) {
        <div [qzComboboxOption]="user" [qzComboboxOptionLabel]="user.name">
          {{ user.name }}
        </div>
      }
    </div>
  </ng-template>
</div>
```

### Async replacement

```html
<div
  qzCombobox
  #combo="qzCombobox"
  [content]="content"
  [options]="results()"
  [filter]="null"
  [loading]="loading()"
  [(inputValue)]="query"
>
  <input qzComboboxInput aria-label="Repository" />

  <ng-template #content qzComboboxContent>
    <div qzComboboxListbox>
      @if (loading()) {
      <div>Loading...</div>
      } @for (result of combo.filteredOptions(); track result.id) {
      <div [qzComboboxOption]="result" [qzComboboxOptionLabel]="result.name">{{ result.name }}</div>
      } @if (combo.empty() && !combo.loading()) {
      <div>No results</div>
      }
    </div>
  </ng-template>
</div>
```

## Virtualized results

Use `[virtualSelection]` and pass `combobox.virtualItems()` to `qzVirtualScroll`.
The supplied records represent the complete loaded set. The normal filter runs against their
logical values and labels. For remote results, supply the already filtered records and set
`[filter]="null"`. Render stable keys with `[qzComboboxVirtualKey]="row.item.key"`.

Focus stays on the input. During an unresolved scroll, the active descendant is absent and Enter
leaves selection unchanged. Ctrl/Meta+Home and Ctrl/Meta+End move to the logical endpoints.
