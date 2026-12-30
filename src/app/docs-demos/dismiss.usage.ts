import { createDismissController, type DismissReason } from '@quartz-headless/core';

/** Closes `panel` with Escape, or with a press or focus outside it. */
export function dismissable(
  panel: HTMLElement,
  trigger: HTMLElement,
  close: (reason: DismissReason) => void,
): () => void {
  const controller = createDismissController({
    document,
    escape: true,
    outsidePointer: true,
    focusOutside: true,
    rootElements: () => [panel], // presses and focus in here never dismiss
    excludeElements: () => [trigger], // the trigger handles its own toggle
    onDismiss: (reason) => close(reason),
  });
  return () => controller.destroy(); // call it when the panel closes
}
