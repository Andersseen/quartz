import { afterEach, describe, expect, it } from 'vitest';
import { CollectionStore, type CollectionItem } from './index';

/** A keyed list reorder moves DOM nodes without destroying (and re-registering) the items. */
describe('CollectionStore after the DOM is reordered', () => {
  afterEach(() => (document.body.innerHTML = ''));

  function setup() {
    const list = document.body.appendChild(document.createElement('ul'));
    const store = new CollectionStore<CollectionItem>({}, document);
    const elements = ['alpha', 'bravo', 'charlie'].map((id) => {
      const element = list.appendChild(document.createElement('li'));
      store.register({ id, label: id, element });
      return element;
    });
    // alpha, bravo, charlie -> charlie, alpha, bravo
    list.prepend(elements[2]);
    return store;
  }
  const order = (store: CollectionStore<CollectionItem>) => store.items().map((item) => item.id);

  it('first/last follow the rendered order', () => {
    const store = setup();
    expect(store.first()?.id).toBe('charlie');
    expect(store.last()?.id).toBe('bravo');
    expect(order(store)).toEqual(['charlie', 'alpha', 'bravo']);
  });

  it('next/previous follow the rendered order and keep the active item', () => {
    const store = setup();
    store.setActive('charlie');
    expect(store.next({ wrap: false })?.id).toBe('alpha');
    expect(store.previous({ wrap: false })?.id).toBe('charlie');
    expect(store.previous({ wrap: false })?.id).toBe('charlie');
  });

  it('typeahead starts from the rendered position', () => {
    const store = setup();
    store.setActive('charlie');
    expect(store.typeahead('a')?.id).toBe('alpha');
  });

  it('leaves the items signal untouched when the order is already right', () => {
    const store = setup();
    store.first();
    const snapshot = store.items();
    store.next();
    expect(store.items()).toBe(snapshot);
  });
});
