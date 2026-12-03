import { focusSafely } from '@quartz-headless/core';

/** Origin of each live toast, so tabbing from one toast to another keeps the outside origin. */
const origins = new WeakMap<Element, HTMLElement | null>();

/**
 * Internal focus return for one toast. It never moves focus while the toast lives; when the toast
 * is destroyed while owning focus, it returns focus to where the user came from, if that element
 * can still take it. Not part of the public API.
 */
export class ToastFocusReturn {
  /** The element inside this toast that has focus, or null when focus is elsewhere. */
  private owned: Element | null = null;
  private destroyed = false;

  constructor(private readonly host: HTMLElement) {}

  focusIn(event: FocusEvent): void {
    const from = event.relatedTarget as HTMLElement | null;
    const wasOwned = this.owned !== null;
    this.owned = event.target as Element;
    if (from && this.host.contains(from)) return;
    // A null origin while already owning focus is the window regaining focus: keep the origin.
    if (!from && wasOwned) return;
    origins.set(this.host, resolveOrigin(from));
  }

  focusOut(event: FocusEvent): void {
    const to = event.relatedTarget as Node | null;
    if (to) {
      if (!this.host.contains(to)) this.owned = null;
      return;
    }
    // No destination: either a real blur, or the focused node is being removed (some engines fire
    // focusout for that, others fire nothing). Decide once the current task's DOM work is done.
    queueMicrotask(() => {
      // Window blur keeps activeElement inside the toast.
      if (!this.destroyed && !this.host.contains(this.host.ownerDocument.activeElement)) {
        this.owned = null;
      }
    });
  }

  destroy(): void {
    this.destroyed = true;
    const owned = this.owned;
    const origin = origins.get(this.host);
    origins.delete(this.host);
    this.owned = null;
    // Content that was removed earlier no longer belongs to the toast: nothing to give back.
    if (!owned || !origin || !this.host.contains(owned)) return;
    const document = this.host.ownerDocument;
    // The host may still be attached here, and an action may move focus itself: look afterwards.
    queueMicrotask(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !this.host.contains(active)) return;
      focusSafely(origin);
    });
  }
}

function resolveOrigin(from: HTMLElement | null): HTMLElement | null {
  if (!from || from === from.ownerDocument.body || from === from.ownerDocument.documentElement) {
    return null;
  }
  for (let node: Element | null = from; node; node = node.parentElement) {
    if (origins.has(node)) return origins.get(node) ?? null;
  }
  return from;
}
