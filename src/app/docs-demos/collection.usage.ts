import { CollectionStore, type CollectionItem } from '@quartz-headless/core';

/** Arrow keys, Home, End and typeahead over the options of `host`, which keeps the focus. */
export function navigateOptions(host: HTMLElement): CollectionStore<CollectionItem> {
  const store = new CollectionStore<CollectionItem>(
    { focusStrategy: 'aria-activedescendant', orientation: 'vertical' },
    document,
  );
  for (const option of Array.from(host.querySelectorAll<HTMLElement>('[role="option"]'))) {
    store.register({
      id: option.id,
      element: () => option,
      disabled: () => option.getAttribute('aria-disabled') === 'true',
    });
  }
  const announce = () => host.setAttribute('aria-activedescendant', store.activeId() ?? '');
  announce(); // the first enabled option starts active
  host.addEventListener('keydown', (event) => {
    if (store.handleKeydown(event)) announce();
  });
  return store;
}
