---
title: Toast
description: Transient application feedback that does not interrupt the page.
group: Primitives
order: 103
---

Toast communicates transient application feedback without taking over the page. Use an inline status message for persistent or field-specific information; use native browser notifications only when the application needs OS-level notification behavior.

## Live demo

::demo[toast]

::playground[quartz-toast]

## Installation and imports

```sh
pnpm quartz add toast
```

```ts
import { ToastService, ToastContainerComponent } from '@quartz-headless/primitives';
```

Render one `<qz-toast-container />` in the application shell. The service supports `show`, `success`, `error`, `warning`, `info`, `dismiss`, `dismissAll`, `pause`, and `resume`.

```ts
this.toast.show({
  type: 'success',
  title: 'Saved',
  message: 'Your changes were saved.',
  duration: 5000,
});
this.toast.show({
  type: 'info',
  message: 'Undo is available',
  actions: [{ label: 'Undo', run: () => this.undo(), dismiss: true }],
});
```

### Custom templates and components

A template receives `$implicit`, `toast`, and `dismiss` in its context. A component content type receives a `context` input with the toast and a dismissal callback.

```ts
this.toast.show({ type: 'info', content: this.toastTemplate, duration: 0 });
```

```html
<ng-template #toastTemplate let-dismiss="dismiss">
  <span>Upload complete</span><button type="button" (click)="dismiss()">Close</button>
</ng-template>
```

> **Differs in the published 0.17.0.** Published 0.17.0 uses the implicit default timeout for actionable toasts. The candidate requires an explicit duration to enable their timeout.

Actions are native buttons with accessible labels; `dismiss: true` closes after activation. Actionable toasts pause while focus is inside and resume when focus leaves. Quartz never moves focus into a newly shown toast. A toast with `actions` and no `duration` stays until it is dismissed (WCAG 2.2.1 Timing Adjustable); pass a `duration` to time it out anyway. In `0.16.0` it closed after the default 5000 ms. Use `duration: 0` for errors that need a decision, too.

### Focus when a toast is removed

> [!NOTE]
> In `0.16.0`, removing a toast that holds focus leaves focus on `body`. What follows describes the `0.17.0` release.

- If a toast is removed **while focus is inside it** (close button, `dismiss: true` action, `dismiss()`, `dismissAll()`, `maxVisible` eviction), focus returns to the element it came from when it entered the toast. Tabbing from one toast into another keeps that original element.
- The element must still be connected and able to take focus. If it was removed, disabled, hidden or made inert, Quartz does nothing and the browser's fallback (`body`) applies. It never picks a substitute.
- If focus is outside the toast, removal does not move it. That includes timed dismissal and a toast that was focused earlier.
- If your action handler moves focus itself, that wins.
- Focus that entered from nowhere (for example from `body`) has no origin, so nothing is restored.

## Complete example

Save with an Undo action and `duration: 0`. It compiles against, and is driven with, both `0.16.0` and the candidate; the browser check asserts where each version puts the live region and where focus goes after the toast is closed:

::source{file="examples/toast/save-toast.ts" title="save-toast.ts"}

## State and accessibility

Options include severity (`type`), duration (`0` persists), one of six physical positions, dismissibility, hover pause, progress display, action buttons, template/component content, and `maxVisible` per placement (default 5). Newest notifications are retained when the limit is exceeded. `closeLabel` (candidate only, see below) sets the accessible name of the built-in close button (default `"Close notification"`; localize it).

> [!IMPORTANT]
> `closeLabel` on `ToastOptions`, `Toast` and `DEFAULT_TOAST_OPTIONS` does not exist in `0.16.0`; passing it there fails to compile. See [Versions and availability](/docs/reference/versions).

## Live-region contract

> [!NOTE]
> In `0.16.0`, `role` is on the `.qz-toast` root (so action and close buttons are inside the live region). The contract below is the `0.17.0` release's.

What Quartz guarantees (unit, browser and installed-package tests check the DOM, not speech):

- Each toast has exactly **one** live region, `.qz-toast__body`: `role="alert"` (assertive) for `error`, `role="status"` (polite) for `success`, `warning` and `info`, with `aria-atomic="true"`. Politeness depends on severity, never on position; the six position containers are `aria-live="off"` and live regions are never nested.
- The region is attached **empty** and filled about one frame later (`data-qz-announced` on `.qz-toast` marks the moment). A `role="status"` element inserted together with its text is not reliably announced; this order makes the text a change inside an existing region.
- The region contains only the title and message, or your template/component content. Built-in action buttons and the close button sit **outside** it, so "Undo" and "Close notification" are not read as part of the message.
- The progress bar is `aria-hidden`, and timer, pause and resume updates never change the region's text, so nothing is re-announced while a toast counts down.
- Showing a toast never moves focus, and dismissing one moves it only as described under "Focus when a toast is removed". Dismissal (including `dismissAll()` on a route change) removes the region with the toast.

What you provide:

- Keep messages short; the whole region is read. Prefer `error` only for failures that need immediate attention.
- Put interactive controls in `actions` rather than inside custom content when possible; anything inside your template is part of the announcement. Do not add another live region inside custom content.
- Leave `duration` unset (or `0`) on toasts with actions, and give them an alternative path: a toast can disappear before a screen-reader user reaches it.
- To change what a toast says, dismiss it and show a new one; toasts are not updated in place.

Whether a specific screen reader speaks each toast once is recorded only by the manual matrix (row 10).

CSS hooks include `data-qz-type`, `data-qz-announced`, `.qz-toast__body`, `.qz-toast__action`, position classes, and `--qz-toast-z-index`, `--qz-toast-gap`, `--qz-toast-inset`, and `--qz-toast-max-width`. Quartz supplies only structural placement. Toast has no special keyboard handling; action controls use native keyboard activation. The service does not start timers without a browser window, and timers/embedded content are tied to the rendered container lifecycle. Avoid server-global state in SSR. CLI source-copy usage is `pnpm quartz add toast`; consult the API reference for options and types.

## Retention policies

Configure one position at a time through the service. Custom renderers can use
`ToastService.queue` to distinguish `pending`, `hidden` and `visible` notifications.

```ts
toastService.setCapacity('top-right', { policy: 'fifo', maxVisible: 3 });
toastService.setCapacity('bottom-right', { policy: 'retain-newest', maxVisible: 3 });
```

FIFO starts a queued notification's countdown when a slot opens. Retain-newest shows the newest
records and allows hidden countdowns to continue. Only visible records enter the default
container's live regions. Call `dismiss(id)` for a visible, pending or hidden notification.
Passing null to `setCapacity` restores the legacy policy for that position.
