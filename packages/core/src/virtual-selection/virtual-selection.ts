import { computed } from '@angular/core';
import { CollectionStore } from '../collection';

export interface VirtualSelectionOption<T> {
  readonly key: string;
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface VirtualSelectionConfig<T> {
  readonly items: readonly VirtualSelectionOption<T>[];
  /** Reveal the index in the current virtualItems array, usually via scrollToIndex. */
  readonly scrollToIndex: (index: number) => void;
}

interface MountedOption {
  readonly id: string;
  readonly optionDisabled: () => boolean;
}

/** Logical navigation shares CollectionStore's keyboard and typeahead behavior. */
export class VirtualSelection<T, M extends MountedOption> {
  readonly #store = new CollectionStore<{
    id: string;
    label: string;
    disabled?: boolean;
    index: number;
    option: VirtualSelectionOption<T>;
  }>();
  #loaded: readonly VirtualSelectionOption<T>[] | null = null;

  readonly #index = computed(() => new Map(this.items().map((item, index) => [item.key, index])));
  readonly active = computed(() => {
    const key = this.#store.activeId();
    if (key === null || !this.#index().has(key)) return null;
    const item = this.items()[this.#index().get(key)!];
    if (item.disabled) return null;
    return this.mounted().find((row) => this.keyOf(row) === key && !row.optionDisabled()) ?? null;
  });

  constructor(
    private readonly items: () => readonly VirtualSelectionOption<T>[],
    private readonly mounted: () => readonly M[],
    private readonly keyOf: (option: M) => string | null,
    private readonly reveal: (index: number) => void,
  ) {}

  position(key: string | null): number | null {
    if (key === null) return null;
    const index = this.#index().get(key);
    return index === undefined ? null : index + 1;
  }

  activate(key: string, reveal = true): void {
    this.#sync();
    this.#store.setActive(key);
    if (reveal) this.#reveal();
  }

  open(preferred: ((value: T) => boolean) | null, last: boolean): void {
    this.#sync();
    const selected =
      preferred && this.#store.enabledItems().find((item) => preferred(item.option.value));
    if (last) this.#store.last();
    else if (selected) this.#store.setActive(selected.id);
    else this.#store.first();
    this.#reveal();
  }

  keydown(event: KeyboardEvent): void {
    this.#sync();
    if (this.#store.handleKeydown(event)) this.#reveal();
  }

  clear(): void {
    this.#store.setActive(null);
  }

  destroy(): void {
    this.#store.destroy();
  }

  #sync(): void {
    const items = this.items();
    if (items === this.#loaded) return;
    this.#loaded = items;
    this.#store.replaceItems(
      items.map((option, index) => ({
        id: option.key,
        label: option.label,
        disabled: option.disabled,
        index,
        option,
      })),
    );
  }

  #reveal(): void {
    const item = this.#store.activeItem();
    if (item) this.reveal(item.index);
  }
}

/** Ignore empty keys and later duplicates so a mounted key has an unambiguous logical record. */
export function uniqueVirtualOptions<T>(
  items: readonly VirtualSelectionOption<T>[],
): VirtualSelectionOption<T>[] {
  const keys = new Set<string>();
  return items.filter(({ key }) => {
    if (!key || keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}
