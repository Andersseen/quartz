/**
 * Internal (not exported from the package barrel): remembers which accordion triggers blurred in the
 * current task. Chromium fires `blur` (with `<body>` already active) when the focused element is
 * REMOVED, before Angular runs `ngOnDestroy` in the same task; `AccordionDirective.unregisterItem` needs
 * to know the trigger held focus so it can move focus to a surviving trigger.
 *
 * It lives here, not on the item, so that implementation state is not part of the public surface.
 * `AccordionItemDirective.blurredThisTask` remains as a deprecated, still-maintained mirror only for
 * source compatibility with 0.16.0.
 */
const blurredThisTask = new WeakSet<object>();

export function rememberBlur(item: object): void {
  blurredThisTask.add(item);
  queueMicrotask(() => blurredThisTask.delete(item));
}

export function blurredInThisTask(item: object): boolean {
  return blurredThisTask.has(item);
}
