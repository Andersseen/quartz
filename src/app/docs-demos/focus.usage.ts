import { createFocusRestorer, createFocusTrap, focusInitialElement } from '@quartz-headless/core';

/** Keeps Tab inside `panel`. The returned function gives the focus back to where it was. */
export function containFocus(panel: HTMLElement): () => void {
  const restorer = createFocusRestorer(document); // remembers document.activeElement
  const trap = createFocusTrap(panel, document);
  const onKeydown = (event: KeyboardEvent) => trap.handleKeydown(event);

  panel.addEventListener('keydown', onKeydown);
  focusInitialElement(panel);

  return () => {
    panel.removeEventListener('keydown', onKeydown);
    trap.destroy();
    restorer.restore(); // does nothing if that element no longer exists
  };
}
