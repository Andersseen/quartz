---
title: 'Recipe: CRUD form in a dialog'
description: A team-member editor with Reactive Forms, Dialog, FormField, Select, Switch and Toast, compiled and driven against the published 0.16.0 packages and the 0.17.0 candidate.
group: Guides
order: 14
---

A list of team members with **Add** and **Edit** buttons. Each opens a dialog with a required name (FormField), a role (Select) and an active flag (Switch), all bound to one Reactive Forms group. Saving shows a pending state, updates the list, closes the dialog, returns focus to the button that opened it and confirms with a toast.

The file below is the one the installed-package check compiles (strict AOT, `strictTemplates`, SSR) in a fresh Angular application outside this repository, using only public entry points. It then drives it in Chromium, Firefox and WebKit against both the published `0.16.0` packages from npm and the `0.17.0` candidate tarballs. Copy it as it is.

```bash
npm install @quartz-headless/core@0.16.0 @quartz-headless/primitives@0.16.0 @angular/forms
```

::source{file="examples/recipes/crud-form/team-members.ts" title="team-members.ts"}

## What the browser check covers

- **Validation:** saving with an empty name keeps the dialog open, shows the error and links it to the input with `aria-describedby`.
- **Select:** the role is chosen with the pointer and shown by label (`displayWith`), not by its value.
- **Switch:** `role="switch"` with `aria-checked` toggles the form value.
- **Pending state:** while the simulated request (150 ms) runs, the Save button is disabled and reads "Saving…".
- **Result:** the list row updates, the dialog closes, focus returns to **Add** or **Edit**, and the toast text appears.
- **Edit and cancel:** Edit opens with the member's values; Cancel closes the dialog and focus returns to that row's Edit button.

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, the name input is `aria-invalid="true"` as soon as the dialog opens, because FormField reflects raw validity. The `0.17.0` candidate waits until the field is touched or the form is submitted. The error message itself is shown by this example's own condition, so it appears at the same moment in both versions. See [FormField](/docs/primitives/form-field#angular-forms-state).

## Adapting it

- Replace `saveMember()` with your API call. Keep the `saving` signal around it so the button cannot submit twice.
- The toast message is plain text: localize it like any other string.
- The styling is yours. Quartz renders no CSS; the example's rules use the `data-qz-*` state attributes.
