import {
  Directive,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ComboboxDirective } from './combobox.directive';

interface ComboboxStatusSnapshot {
  readonly status: 'loading' | 'empty' | 'results';
  readonly count: number;
}

const sameSnapshot = (
  a: ComboboxStatusSnapshot | null,
  b: ComboboxStatusSnapshot | null,
): boolean => a === b || (!!a && !!b && a.status === b.status && a.count === b.count);

/**
 * A polite, atomic status region for the combobox's result count. Quartz owns *when* the region
 * changes; the consumer owns *what it says* (render localized text from `status()` and `count()`).
 *
 * - Place it inside `[qzCombobox]`, outside the popup template, so it exists before it changes.
 * - It publishes a settled snapshot `delay` ms after the last change (rapid typing and async
 *   replacements produce one update), never during IME composition, and only while the popup is
 *   open. Identical snapshots are not republished, so nothing is announced twice.
 * - It never moves focus and never touches `aria-activedescendant` or the listbox.
 */
@Directive({
  selector: '[qzComboboxStatus]',
  exportAs: 'qzComboboxStatus',
  standalone: true,
  host: {
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true',
    '[attr.data-qz-combobox-status]': 'status() ?? "idle"',
  },
})
export class ComboboxStatusDirective {
  readonly combobox = inject(ComboboxDirective);
  private readonly document = inject(DOCUMENT);

  /** Milliseconds the combobox state must stay unchanged before the region updates. */
  readonly delay = input(300, { transform: numberAttribute });

  readonly #snapshot = signal<ComboboxStatusSnapshot | null>(null, { equal: sameSnapshot });

  /** Settled status to announce, or `null` while the popup is closed (render nothing then). */
  readonly status = computed(() => this.#snapshot()?.status ?? null);
  /** Settled number of rendered options (see `ComboboxDirective.optionCount`). */
  readonly count = computed(() => this.#snapshot()?.count ?? 0);

  constructor() {
    effect((onCleanup) => {
      if (!this.combobox.isOpen()) {
        this.#snapshot.set(null);
        return;
      }
      // The browser owns the text during composition; wait for `compositionend`.
      if (this.combobox.isComposing()) return;
      const next: ComboboxStatusSnapshot = {
        status: this.combobox.status(),
        count: this.combobox.optionCount(),
      };
      const delay = this.delay();
      const view = this.document.defaultView;
      if (!view || !(delay > 0)) {
        untracked(() => this.#snapshot.set(next));
        return;
      }
      const timer = view.setTimeout(() => this.#snapshot.set(next), delay);
      onCleanup(() => view.clearTimeout(timer));
    });
  }
}
