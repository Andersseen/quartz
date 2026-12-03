/**
 * Internal (not exported from the package barrel): lets a step trigger ask its stepper whether a
 * panel for its step is actually rendered, because `aria-controls` needs a real target. The query
 * reads the stepper's panel registry signal, so callers in a `computed()` stay reactive.
 */
type PanelQuery = (stepValue: unknown) => boolean;

const queries = new WeakMap<object, PanelQuery>();

export function providePanelPresence(stepper: object, query: PanelQuery): void {
  queries.set(stepper, query);
}

export function hasRenderedPanel(stepper: object, stepValue: unknown): boolean {
  return queries.get(stepper)?.(stepValue) ?? false;
}
