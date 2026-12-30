---
title: Compatibility
description: Verified Angular, TypeScript, Node, browser, SSR and hydration support, and the limits of that evidence.
group: Guides
order: 17
---

Quartz is verified against **installed package tarballs** in a separate Angular application, not against the monorepo. The full statement, with reproduction commands, is in [`docs/compatibility.md`](https://github.com/Andersseen/quartz/blob/main/docs/compatibility.md).

## Published version

[Versions and availability](/docs/reference/versions) names the version on npm and the Angular versions it was verified on.

## What was checked on each version

- Strict AOT (`strictTemplates`, `skipLibCheck: false`) of an app that imports only `@quartz-headless/core`, `@quartz-headless/primitives` and `@quartz-headless/primitives/forms`; a deliberately invalid binding must fail the build.
- Real server rendering: identical requests produce identical HTML, sequentially and concurrently.
- Hydration without errors, replaced server nodes, duplicate ids or dangling ARIA references.
- Keyboard and pointer interaction in Chromium, Firefox and WebKit, and axe on the meaningful states.

## SSR and hydration notes

- Generated ids are scoped to the Angular application (`QzIdGenerator`), so every request numbers from 1 and the server and client agree. Pass your own `id` to `qzFormField`.

- The server has no viewport: responsive primitives render their desktop default and settle after hydration. A hydrated Sidebar on a phone starts closed.
- Set the SSR host allow-list (`security.allowedHosts`, or `NG_ALLOWED_HOSTS`) or Angular silently falls back to client rendering.
- Under zoneless change detection, read non-signal state through a signal (`toSignal(control.valueChanges)`).

## Known limits

- **Genuine browser autofill is verified in Chrome only.** In 0.19 Chrome's own autofill engine filled a form (synthetic address, throwaway profile) and the directive detected it, emitted `autofilledChange` once per field and updated Angular Forms. The fill was triggered through the DevTools protocol, not a popup selection. Firefox and Safari/WebKit could not be exercised by automation and are unverified; `AutofillDirective` stays best-effort and depends on the browser exposing `:-webkit-autofill` / `:autofill`, so do not assume universal support.
- A physical IME and an OS-clipboard paste in Firefox/WebKit have not been tested with `qz-input-otp`.
- No real screen-reader pass has been recorded yet; automated checks do not replace it.
