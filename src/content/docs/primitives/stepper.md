---
title: Stepper
description: 'Sequential flow primitive with controlled value, linear navigation, completed/disabled state, orientation and RTL-aware keyboard focus.'
group: Primitives
order: 120
---

## At a glance

- **Controlled** — Active step is a value model, not an index
- **Linear** — Consumers supply completed state; Quartz enforces navigation
- **ARIA** — Buttons, aria-current=step and panel relationships
- **CLI** — pnpm quartz add stepper

## Live examples

::demo[stepper]

## Code

### Linear setup flow

```html
<div qzStepper [(value)]="step" linear>
  <button qzStep="account" [qzStepCompleted]="accountValid()" qzStepTrigger>Account</button>
  <button qzStep="profile" qzStepTrigger>Profile</button>

  <section qzStepPanel="account">...</section>
  <section qzStepPanel="profile">...</section>

  <button qzStepperPrevious>Previous</button>
  <button qzStepperNext>Next</button>
</div>
```

## Contract

Stepper owns **navigation according to the state you give it**; you own validation and completion. It never inspects a form: pass `[qzStepCompleted]` from your own source of truth (for example `form.valid` from Angular Forms,
converted to a signal) and Stepper decides whether a step is reachable.

- **Value.** `value` is a two-way model of step values (compared with `compareWith`, default `Object.is`). `null` selects the first enabled step. A controlled value that matches no step activates nothing and is left untouched
  (no silent rewrite); one trigger stays in the tab order.
- **Linear.** `goTo()`, triggers and Next only reach a step when every preceding _enabled_ step is completed; moving backwards is always allowed. Writing `value` yourself is your authority and is not vetoed.
- **Next / Previous** walk the steps in DOM order, skipping disabled ones, and never move backwards from a disabled active step. A disabled step that is already active stays active until the user leaves it.
- **Dynamic steps.** Steps, triggers and panels can be added, removed and reordered at any time; completion, `aria-controls` and panel ids update reactively. When the active step disappears, Stepper recovers to the nearest
  preceding step that the linear contract allows, then the nearest following one; if none is reachable the value becomes `null`. Recovery never lands on a step `goTo()` would refuse.
- **Disabled.** `qzStepDisabled` (on the step) and `qzStepTriggerDisabled` both make a trigger non-navigable: default selection, arrows, Home/End and type-ahead skip it.
- **Keyboard.** Arrow keys (RTL-aware), Home, End and type-ahead apply **only** to keys pressed on a step trigger, so typing, caret movement and Home/End inside a form field in a panel are untouched.
  `activationMode="manual"` (default) moves focus only; `automatic` also activates (still subject to linear rules).
- **ARIA.** Triggers expose `aria-current="step"` and `aria-controls` (only while a panel for the step is rendered); panels are `role="region"`, labelled by their trigger, `hidden` while inactive.

### Linear flow driven by Angular Forms

```ts
readonly account = new FormGroup({
  name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
});
private readonly status = toSignal(this.account.statusChanges.pipe(startWith(this.account.status)), {
  initialValue: this.account.status,
});
readonly accountValid = computed(() => this.status() === 'VALID');
```

```html
<div qzStepper linear [(value)]="step">
  <div qzStep="account" [qzStepCompleted]="accountValid()">
    <button qzStepTrigger>Account</button>
  </div>
  <div qzStep="review"><button qzStepTrigger>Review</button></div>
  <section qzStepPanel="account" [formGroup]="account">…</section>
  <section qzStepPanel="review">…</section>
  <button qzStepperPrevious>Previous</button>
  <button qzStepperNext>Next</button>
</div>
```

The compiled, SSR-hydrated version (including a dynamic step) is `consumer/app/src/app/pages/surface.page.ts`.
