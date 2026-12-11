---
title: Scroll Lock
description: 'A small Document-scoped foundation for locking body scroll across nested dialogs, drawers and floating workflows.'
group: Core
order: 33
---

## At a glance

- **Nested** — Multiple consumers coordinate through a per-Document lock count
- **SSR** — No DOM work when there is no browser window
- **Cleanup** — destroy releases every outstanding lock for the consumer
- **CLI** — pnpm quartz add scroll-lock

## Live examples

::demo[scroll-lock]

## Code

### Document lock

```ts
import { DOCUMENT } from '@angular/common';
import { inject, signal } from '@angular/core';
import { createScrollLock } from '@quartz-headless/core';

private readonly document = inject(DOCUMENT);
private readonly scrollLock = createScrollLock(this.document);
locked = signal(false);

lock(): void {
  this.scrollLock.lock();
  this.locked.set(true);
}
```

## Contract and limits

> [!NOTE]
> **Differs in the published 0.16.0.** In `0.16.0`, releasing the lock (for example when a dialog closes) could erase an inline `overflow-x`/`overflow-y` style. The `0.17.0` candidate restores inline overflow exactly. See the [upgrade guide](/docs/migration/upgrading-to-0-17).

- The last release restores the body's inline `overflow`, `overflow-x`, `overflow-y` and `!important` priority exactly, and removes a `style` attribute the lock created.
- Only `body` overflow is locked. If your CSS makes `<html>` the scroll container, lock it yourself.
- No scrollbar-width compensation is applied; do not change body overflow while a lock is held.
