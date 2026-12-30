/** `document` has lost its focus: the focused element was removed, or nothing was focused. */
function focusIsLost(document: Document): boolean {
  const active = document.activeElement;
  return !active || active === document.body || active === document.documentElement;
}

interface Watcher {
  readonly root: HTMLElement;
  /** Last element focused inside `root`, while focus has not moved anywhere else. */
  focused: Element | null;
  /** Focus has been inside `root` at some point: only then can it be the place to return to. */
  engaged: boolean;
  readonly layer: boolean;
  readonly recover: () => boolean;
}

/** Watchers of each document, in the order they were created: the last layer is on top. */
const watchersByDocument = new WeakMap<Document, Watcher[]>();

export interface FocusLossOptions {
  /** A surface above the page (dialog, popover, menu), as opposed to an inline widget. */
  layer: boolean;
  /** Moves focus to its new place. Returns `false` when there is none, so an outer one tries. */
  recover: () => boolean;
}

/**
 * Calls `recover` when the focused element inside `root` is removed from the document and focus
 * falls to `body`. Runs in a microtask after the change, so focus moved by the application in the
 * same task (an `afterNextRender`, for example) always wins. Focus the user dropped by pressing
 * an empty area is not a loss. With nested roots, the innermost one that can recover does.
 *
 * Returns the function that stops watching; it tells whether `root` still held focus or had just
 * lost it.
 */
export function watchFocusLoss(root: HTMLElement, options: FocusLossOptions): () => boolean {
  const document = root.ownerDocument;
  const view = document.defaultView;
  if (!view) return () => false;

  const active = document.activeElement;
  const watcher: Watcher = {
    root,
    focused: active && root.contains(active) ? active : null,
    engaged: !!active && root.contains(active),
    layer: options.layer,
    recover: options.recover,
  };
  const watchers = watchersByDocument.get(document) ?? [];
  watchersByDocument.set(document, watchers);
  watchers.push(watcher);

  const onFocusIn = (event: FocusEvent) => {
    watcher.focused = event.target as Element;
    watcher.engaged = true;
  };
  const onFocusOut = () => {
    // Some browsers also report the removal of the focused element as a `focusout`. The element
    // is still connected afterwards only when focus really went somewhere else.
    queueMicrotask(() => {
      const last = watcher.focused;
      if (last?.isConnected && document.activeElement !== last) watcher.focused = null;
    });
  };
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  const observer = new view.MutationObserver(() => settle(document));
  observer.observe(root, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    const index = watchers.indexOf(watcher);
    if (index !== -1) watchers.splice(index, 1);
    const last = watcher.focused;
    watcher.focused = null;
    return !!last && (!last.isConnected || document.activeElement === last);
  };
}

/**
 * For a layer that closes and cannot return focus because its opener is gone: the layer below that
 * held focus before takes it, if there is one. Deferred, so the application can move it first.
 */
export function returnFocusToLayerBelow(document: Document): void {
  if (!document.defaultView || !focusIsLost(document)) return;
  queueMicrotask(() => {
    if (!focusIsLost(document)) return;
    const layers = (watchersByDocument.get(document) ?? []).filter((w) => w.layer && w.engaged);
    for (const layer of layers.reverse()) if (layer.recover()) return;
  });
}

function settle(document: Document): void {
  const watchers = watchersByDocument.get(document) ?? [];
  const lost = watchers.filter((watcher) => watcher.focused && !watcher.focused.isConnected);
  if (!lost.length) return;
  for (const watcher of lost) watcher.focused = null;
  if (!focusIsLost(document)) return;
  lost.reverse().sort((a, b) => (a.root.contains(b.root) ? 1 : b.root.contains(a.root) ? -1 : 0));
  for (const watcher of lost) if (watcher.recover()) return;
}
