import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { VirtualSelection, uniqueVirtualOptions } from './virtual-selection';

describe('logical selection', () => {
  it('navigates to an unmounted item and exposes only the row with the current key', () => {
    const items = signal(
      Array.from({ length: 10_000 }, (_, i) => ({
        key: String(i),
        label: `Option ${i}`,
        value: i,
        disabled: i === 9_998,
      })),
    );
    const key = signal<string | null>('0');
    const row = { id: 'mounted-row', virtualKey: key, optionDisabled: () => false };
    const reveal = vi.fn();
    const selection = new VirtualSelection(
      items,
      () => [row],
      (option) => option.virtualKey(),
      reveal,
    );
    selection.open(null, false);
    expect(selection.active()).toBe(row);

    selection.keydown(new KeyboardEvent('keydown', { key: 'End' }));
    expect(reveal).toHaveBeenLastCalledWith(9_999);
    expect(selection.active()).toBeNull();

    selection.keydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(reveal).toHaveBeenLastCalledWith(9_997);
    key.set('9999');
    expect(selection.active()).toBeNull();
    key.set('9997');
    expect(selection.active()).toBe(row);

    items.update((rows) => rows.filter((item) => item.key !== '9997'));
    expect(selection.active()).toBeNull();
    selection.destroy();
  });

  it('keeps the first nonempty key and preserves supplied order', () => {
    const items = ['b', '', 'a', 'b'].map((key, value) => ({ key, label: key, value }));
    expect(uniqueVirtualOptions(items).map((item) => item.value)).toEqual([0, 2]);
  });
});
