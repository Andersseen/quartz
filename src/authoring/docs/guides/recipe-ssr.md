---
title: 'Recipe: SSR and hydration'
description: A server-rendered, hydrated, zoneless page with Tabs and a Popover, including overlay cleanup on route change, compiled and driven against the published 0.16.0 packages and the 0.17.0 candidate.
group: Guides
order: 16
---

An inventory panel with Tabs and a help Popover, rendered on the server and hydrated in the browser. The data lives in a consumer-owned root service. Nothing in the component touches browser APIs at construction, so it renders on the server; the Popover's overlay is created only in the browser, on demand, and removed when the route is left.

The installed-package check builds this file with Angular SSR (strict AOT), serves it with the application's own Node server and drives it in Chromium, Firefox and WebKit against both the published `0.16.0` packages and the `0.17.0` candidate.

```ts
// app.config.ts
export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideClientHydration(withEventReplay()),
  ],
};
```

::source{file="examples/recipes/ssr/inventory-panel.ts" title="inventory-panel.ts"}

## What the browser check covers

- **Server HTML:** the response already contains the tab list and the data, with hydration annotations.
- **Hydration reuses the DOM:** nodes captured before the application boots are still connected afterwards; nothing is re-created.
- **Interactive after hydration:** switching tabs and opening the popover work.
- **Route destruction:** navigating away removes the popover's overlay from `<body>`.
- No console errors and no hydration mismatch warnings.

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, generated ids (`qz-tabs-…`) come from module-level counters: on a server they keep counting across requests, and after hydration the client's ids replace the server's. The `0.17.0` candidate scopes ids to each application, so the server and client ids are identical; the browser check asserts that on the candidate. If you stay on `0.16.0`, give elements you reference (tests, `aria-labelledby`) explicit ids. See [SSR and lifecycle](/docs/guides/ssr-and-lifecycle#ids).

## Adapting it

- Load data in a resolver or a service that reads `TransferState`, so the browser does not fetch it again after hydration.
- Do not wrap Quartz hosts in `ngSkipHydration`.
