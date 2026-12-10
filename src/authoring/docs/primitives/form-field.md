---
title: FormField
description: 'Compose native and Quartz controls with stable labels, descriptions, errors and optional Angular Forms state.'
group: Primitives
order: 180
---

## At a glance

FormField connects labels, hints, validation messages and a control. It does not own validation policy or add visual styles. Use a stable unique `id` on each field root; generated IDs are deliberately avoided so server and browser markup agree.

## Installation and imports

Install `@quartz-headless/primitives`. Structural directives come from the base entry point. Add `FormFieldStateDirective` from `@quartz-headless/primitives/forms` only when the control uses Angular Forms.

```ts
import {
  FormFieldDirective,
  FormFieldControlDirective,
  FormFieldLabelDirective,
  FormFieldDescriptionDirective,
  FormFieldErrorDirective,
} from '@quartz-headless/primitives';
import { FormFieldStateDirective } from '@quartz-headless/primitives/forms';
```

## Live demo

::demo[controls-text-files]

## Accessible native input

```html
<div qzFormField id="account-email" [invalid]="showEmailError()">
  <label qzFormFieldLabel for="account-email-control">Email</label>
  <p qzFormFieldDescription id="account-email-hint">Use your work address.</p>
  @if (showEmailError()) {
  <p qzFormFieldError id="account-email-error">Enter a valid email address.</p>
  }
  <input qzFormFieldControl id="account-email-control" type="email" />
</div>
```

The control receives `aria-labelledby`, `aria-describedby` and `aria-invalid` from the projected parts. Give every description and error a distinct, stable `id`; a native `<label>` keeps its normal `for` association. For button-like Quartz controls, use a non-label element with `qzFormFieldLabel` and let `aria-labelledby` name the control.

## Angular Forms state

Import `FormFieldStateDirective` next to the control's native or Quartz Forms directive. The observer follows Angular control events for invalid, touched, dirty, disabled and pending state. Structural composition alone does not mark fields invalid or decide when to show errors.

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, `aria-invalid` reflects raw validity: an untouched required control is already `aria-invalid="true"`. `showInvalid()` is **Unreleased: 0.17.0 candidate only.** With `0.16.0`, decide visibility from the field state yourself, as the complete example below does (`isInvalid() && (isTouched() || submitted())`). See [Versions and availability](/docs/reference/versions).

With Forms state in the `0.17.0` candidate, `aria-invalid` follows `showInvalid()`: the control is invalid **and** the user has touched or edited it. An untouched required field is not announced as invalid before the user attempts it (ARIA: authors should not flag required fields the user has not yet attempted); a submit handler that calls `markAllAsTouched()` exposes every error at once. `writeValue`/`setValue` stays silent (neither touched nor dirty), and `reset()` clears it. Without Forms state, `aria-invalid` is exactly your `invalid` input — you choose the timing.

The root and control expose `data-invalid` (raw validity, for styling) and `data-disabled`; the root also exposes `data-touched`, `data-dirty` and `data-pending` when active. Consumer CSS owns presentation.

`FormFieldDirective` accepts `id` (required), `invalid`, `touched`, `dirty`, `disabled` and `required`. `FormFieldControlDirective` accepts an optional control `id`; the label resolves to `<root-id>-label` unless its `id` is supplied. Descriptions and errors require explicit IDs. The structural directives have no outputs. A disabled field state adds `aria-disabled` to its control and the native `disabled` attribute; validation visibility remains consumer-owned. Native labels preserve click/focus behavior. Button-like Quartz controls use a span or other non-label element for their field label.

## Validation announcements

FormField owns **relationships**, not announcements. What Quartz guarantees:

- Every **rendered** error is referenced by `aria-describedby`, after the descriptions, in DOM order, whatever validity the field reports — when to show an error is your decision, and a visible error must stay associated. Render errors conditionally (`@if`); an error hidden with CSS is still read as a description. Adding or removing parts never leaves a dangling id.
- Labels, descriptions and errors belong to their **nearest** `qzFormField`, so a field nested inside another (a group with its own fields) keeps its own relationships.
- Pending async validation changes neither `aria-invalid` nor `aria-describedby`; the settled result changes each attribute once.
- `qzFormFieldError` adds **no** `role="alert"` or `aria-live`. Changing `aria-invalid` or `aria-describedby` is read when the user next focuses the control; it is not announced by itself.

What you choose, per scenario:

| Scenario                                    | Recommended                                                                                                                                  | Avoid                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Submit with errors (sync)                   | One persistent `role="status"` summary that exists before submit ("Please fix 2 errors"); optionally move focus to the first invalid control | `role="alert"` on every error — several assertive interruptions at once |
| Error appears on blur                       | Nothing live: the user has moved on; `aria-invalid` + `aria-describedby` are read when they return                                           | `role="alert"`, which interrupts the field they are now in              |
| Async result while the user is still typing | A persistent polite region around the error slot; render nothing while pending                                                               | "Checking…" text in a live region (noise on every keystroke)            |
| Critical, blocking error (rare)             | `role="alert"` on one message                                                                                                                | Alerts for routine validation                                           |

A complete example that works with both `0.16.0` and the candidate. It is compiled and driven against both, and the browser check asserts the `aria-invalid` difference above:

::source{file="examples/form-field/email-field.ts" title="email-field.ts"}

Synchronous validation with a submit summary (`showInvalid()` needs the candidate):

```html
<form [formGroup]="form" (ngSubmit)="submit()" novalidate>
  <div qzFormField id="email" required #email="qzFormField">
    <label qzFormFieldLabel for="email-control">Email</label>
    <p qzFormFieldDescription id="email-hint">Work address.</p>
    @if (email.showInvalid()) {
    <p qzFormFieldError id="email-error">Enter a valid email.</p>
    }
    <input qzFormFieldControl formControlName="email" type="email" />
  </div>
  <button type="submit">Save</button>
  <p role="status">{{ summary() }}</p>
</form>
```

```ts
submit() {
  this.form.markAllAsTouched();
  const errors = Object.values(this.form.controls).filter((c) => c.invalid).length;
  this.summary.set(errors ? `Please fix ${errors} errors` : 'Saved'); // localize these
}
```

Asynchronous validation, announced once when it settles:

```html
<div qzFormField id="username">
  <label qzFormFieldLabel for="username-control">Username</label>
  <p qzFormFieldDescription id="username-hint">Checked as you type.</p>
  <div role="status">
    @if (form.controls.username.hasError('taken')) {
    <p qzFormFieldError id="username-error">That name is taken.</p>
    }
  </div>
  <input qzFormFieldControl formControlName="username" />
</div>
```

Automated tests check the attributes and DOM transitions above; what a screen reader speaks is recorded only by the manual matrix (rows 6 and 7).

## SSR and limitations

Each field root `id` must be unique in the rendered application and stable between server and client. Hint and error IDs are explicit so conditional content cannot leave generated or cross-request references. Dynamic projected parts update the description list.

## API reference and Volt differences

- [`FormFieldDirective`](/docs/reference/api/primitives/form-field-directive)
- [`FormFieldControlDirective`](/docs/reference/api/primitives/form-field-control-directive)
- [`FormFieldLabelDirective`](/docs/reference/api/primitives/form-field-label-directive)
- [`FormFieldDescriptionDirective`](/docs/reference/api/primitives/form-field-description-directive)
- [`FormFieldErrorDirective`](/docs/reference/api/primitives/form-field-error-directive)
- [`FormFieldStateDirective`](/docs/reference/api/forms/form-field-state-directive)

Quartz uses attribute directives on consumer-owned markup, explicit stable IDs, and a separate optional Forms observer. It does not reproduce Volt's visual component API.
