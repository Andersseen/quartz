import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComboboxContentDirective } from './combobox-content.directive';
import { ComboboxInputDirective } from './combobox-input.directive';
import { ComboboxListboxDirective } from './combobox-listbox.directive';
import { ComboboxOptionDirective } from './combobox-option.directive';
import { ComboboxStatusDirective } from './combobox-status.directive';
import { ComboboxDirective, type ComboboxFilter } from './index';

const DELAY = 40;
const CITIES = ['Madrid', 'Paris', 'Prague', 'Porto', 'Lisbon'];

@Component({
  standalone: true,
  imports: [
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxContentDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
    ComboboxStatusDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      qzCombobox
      #combo="qzCombobox"
      [options]="items()"
      [loading]="loading()"
      [filter]="filter()"
      [multiple]="multiple()"
      [(values)]="values"
    >
      <input aria-label="City" qzComboboxInput />
      <p qzComboboxStatus #status="qzComboboxStatus" [delay]="delay()" data-testid="status">
        @switch (status.status()) {
          @case ('loading') {
            Loading
          }
          @case ('empty') {
            No cities
          }
          @case ('results') {
            {{ status.count() }} cities
          }
        }
      </p>
      <ng-template qzComboboxContent>
        <ul qzComboboxListbox aria-label="Cities">
          @for (item of combo.filteredOptions(); track item) {
            <li [qzComboboxOption]="item">{{ item }}</li>
          }
        </ul>
      </ng-template>
    </div>
  `,
})
class Host {
  readonly delay = signal(DELAY);
  readonly items = signal<readonly string[]>(CITIES);
  readonly loading = signal(false);
  readonly filter = signal<ComboboxFilter<string> | null | undefined>(undefined);
  readonly multiple = signal(false);
  readonly values = signal<readonly string[]>([]);
}

/** Records every distinct text the status region shows, in order (what a live region exposes). */
function recordRegion(region: HTMLElement): { texts: string[]; stop: () => void } {
  const texts: string[] = [];
  const read = () => region.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const observer = new MutationObserver(() => {
    const text = read();
    if (text !== (texts.at(-1) ?? '')) texts.push(text);
  });
  observer.observe(region, { childList: true, subtree: true, characterData: true });
  return { texts, stop: () => observer.disconnect() };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, DELAY * 3));

describe('ComboboxStatusDirective', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const input = () => screen.getByRole('combobox') as HTMLInputElement;
  const region = () => screen.getByTestId('status');
  const type = (value: string) => {
    input().value = value;
    fireEvent.input(input());
  };

  async function setup() {
    const result = await render(Host);
    // Mirror the default filter while letting a test switch to async (filter = null).
    result.fixture.componentInstance.filter.set(
      (option, query) => !query || option.toLowerCase().includes(query.toLowerCase()),
    );
    result.fixture.detectChanges();
    return result;
  }

  it('is a polite, atomic status region outside the listbox, empty while closed', async () => {
    await setup();
    expect(region()).toHaveAttribute('role', 'status');
    expect(region()).toHaveAttribute('aria-live', 'polite');
    expect(region()).toHaveAttribute('aria-atomic', 'true');
    expect(region()).toHaveAttribute('data-qz-combobox-status', 'idle');
    expect(region()).toHaveTextContent('');
    expect(region()).not.toHaveAttribute('tabindex');

    type('p');
    const listbox = await screen.findByRole('listbox');
    // Options must never be inside a live region: the listbox carries no aria-live and does not
    // contain the status element.
    expect(listbox).not.toHaveAttribute('aria-live');
    expect(listbox.contains(region())).toBe(false);
    expect(region().closest('[aria-live]:not([data-testid="status"])')).toBeNull();
  });

  it('announces the settled result count and the empty state', async () => {
    await setup();
    const log = recordRegion(region());
    type('pr');
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));
    expect(region()).toHaveAttribute('data-qz-combobox-status', 'results');

    type('zz');
    await waitFor(() => expect(region()).toHaveTextContent('No cities'));
    expect(region()).toHaveAttribute('data-qz-combobox-status', 'empty');
    expect(log.texts).toEqual(['1 cities', 'No cities']);
    log.stop();
  });

  it('publishes one update for rapid typing, never the intermediate counts', async () => {
    const { fixture } = await setup();
    const log = recordRegion(region());
    // Each keystroke is rendered (the listbox really changes) before the next one arrives.
    for (const query of ['p', 'pr', 'p', 'po']) {
      type(query); // 3, 1, 3, 1 options
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, DELAY / 4));
    }
    expect(screen.getAllByRole('option').map((o) => o.textContent?.trim())).toEqual(['Porto']);
    await settle();
    expect(log.texts).toEqual(['1 cities']);
    log.stop();
  });

  it('does not re-announce identical state (same count, replaced options, re-render)', async () => {
    const { fixture } = await setup();
    const host = fixture.componentInstance;
    const log = recordRegion(region());
    type('pa'); // Paris
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));

    type('pr'); // Prague: different query, same count
    await settle();
    host.items.set([...CITIES]); // async replacement with an equal list
    fixture.detectChanges();
    await settle();
    expect(log.texts).toEqual(['1 cities']);
    log.stop();
  });

  it('announces loading only when it lasts, then the results that replaced it', async () => {
    const { fixture } = await setup();
    const host = fixture.componentInstance;
    host.filter.set(null); // the consumer filters remotely
    host.items.set([]);
    fixture.detectChanges();
    const log = recordRegion(region());

    // A fetch that resolves inside the settle window is never announced as "Loading".
    host.loading.set(true);
    type('p');
    await screen.findByRole('listbox');
    host.items.set(['Paris', 'Prague']);
    host.loading.set(false);
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('2 cities'));
    expect(log.texts).toEqual(['2 cities']);

    // A slow fetch: loading is announced, then the replacement results, then an empty result.
    host.loading.set(true);
    type('po');
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('Loading'));
    host.items.set(['Porto']);
    host.loading.set(false);
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));
    host.items.set([]);
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('No cities'));
    // Empty -> results transition.
    host.items.set(['Porto', 'Pori']);
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('2 cities'));
    expect(log.texts).toEqual(['2 cities', 'Loading', '1 cities', 'No cities', '2 cities']);
    log.stop();
  });

  it('keeps focus on the input and preserves aria-activedescendant across updates', async () => {
    const { fixture } = await setup();
    const host = fixture.componentInstance;
    input().focus();
    type('p');
    await waitFor(() => expect(region()).toHaveTextContent('3 cities'));
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fixture.detectChanges();
    const active = input().getAttribute('aria-activedescendant');
    expect(active).toBe(screen.getAllByRole('option')[1].id);

    // A status transition (loading on and off with the same options) must not move anything.
    host.loading.set(true);
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('Loading'));
    host.loading.set(false);
    fixture.detectChanges();
    await waitFor(() => expect(region()).toHaveTextContent('3 cities'));
    expect(document.activeElement).toBe(input());
    expect(input().getAttribute('aria-activedescendant')).toBe(active);

    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fixture.detectChanges();
    expect(input().getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[2].id);
  });

  it('clears immediately on close and re-announces on the next open', async () => {
    await setup();
    const log = recordRegion(region());
    type('pr');
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));
    fireEvent.keyDown(input(), { key: 'Escape' });
    await waitFor(() => expect(region()).toHaveTextContent(''));
    expect(region()).toHaveAttribute('data-qz-combobox-status', 'idle');
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    await waitFor(() => expect(region()).toHaveTextContent(/\d+ cities/));
    expect(log.texts[0]).toBe('1 cities');
    expect(log.texts[1]).toBe('');
    log.stop();
  });

  it('does not update during IME composition and settles once it ends', async () => {
    const { fixture } = await setup();
    const host = fixture.componentInstance;
    input().focus();
    type('p');
    await waitFor(() => expect(region()).toHaveTextContent('3 cities'));
    const log = recordRegion(region());

    fireEvent.compositionStart(input());
    input().value = 'pr';
    fireEvent.input(input(), { isComposing: true });
    host.loading.set(true); // even a consumer state change waits for the composition
    fixture.detectChanges();
    await settle();
    expect(log.texts).toEqual([]);

    host.loading.set(false);
    input().value = 'pra';
    fireEvent.compositionEnd(input());
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));
    expect(log.texts).toEqual(['1 cities']);
    log.stop();
  });

  it('multiple mode: a toggle that resets the query announces the restored count once', async () => {
    const { fixture } = await setup();
    const host = fixture.componentInstance;
    host.multiple.set(true);
    fixture.detectChanges();
    type('pr');
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));
    const log = recordRegion(region());

    fireEvent.click(screen.getByRole('option', { name: 'Prague' }));
    fixture.detectChanges();
    expect(host.values()).toEqual(['Prague']);
    expect(screen.getByRole('listbox')).toBeInTheDocument(); // stays open
    await waitFor(() => expect(region()).toHaveTextContent('5 cities'));
    await settle();
    expect(log.texts).toEqual(['5 cities']);
    log.stop();
  });

  describe('announcement scheduling (controlled clock)', () => {
    /** Moves the clock, then renders whatever the elapsed timers published. */
    const advance = (ms: number) => {
      vi.advanceTimersByTime(ms);
      TestBed.tick();
    };
    const text = () => region().textContent?.replace(/\s+/g, ' ').trim();

    async function clocked(delay: number) {
      const { fixture } = await setup();
      fixture.componentInstance.delay.set(delay);
      fixture.detectChanges();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const press = (value: string) => {
        type(value);
        TestBed.tick();
      };
      return { fixture, press };
    }

    it.each([300, 500, 700])(
      'publishes each of 2, 1 and 0 results exactly once, %i ms after the change',
      async (delay) => {
        const { press } = await clocked(delay);
        const log = recordRegion(region());
        for (const [query, expected] of [
          ['pa', '1 cities'],
          ['p', '3 cities'],
          ['pr', '1 cities'],
          ['zz', 'No cities'],
        ]) {
          const before = text();
          press(query);
          // The active option is already exposed; the count follows only after the pause.
          expect(input().getAttribute('aria-activedescendant')).toBe(
            screen.queryAllByRole('option')[0]?.id ?? null,
          );
          advance(delay - 1);
          expect(text()).toBe(before);
          advance(1);
          expect(text()).toBe(expected);
          await Promise.resolve(); // let the region recorder observe this state
        }
        expect(log.texts).toEqual(['1 cities', '3 cities', '1 cities', 'No cities']);
        log.stop();
      },
    );

    it('cancels a pending announcement when the popup is dismissed', async () => {
      const { press } = await clocked(300);
      press('pr');
      advance(299);
      fireEvent.keyDown(input(), { key: 'Escape' });
      TestBed.tick();
      expect(vi.getTimerCount()).toBe(0);
      advance(1000);
      expect(text()).toBe('');
      expect(region()).toHaveAttribute('data-qz-combobox-status', 'idle');
    });

    it('cancels a pending announcement when a composition starts', async () => {
      const { press } = await clocked(300);
      press('pr');
      advance(299);
      fireEvent.compositionStart(input());
      TestBed.tick();
      advance(1000);
      expect(text()).toBe('');
      fireEvent.compositionEnd(input());
      TestBed.tick();
      advance(300);
      expect(text()).toBe('1 cities');
    });
  });

  it('re-activates the first rendered option after a re-filter that keeps an earlier option', async () => {
    const { fixture } = await setup();
    input().focus();
    type('pr'); // Prague only
    await waitFor(() => expect(region()).toHaveTextContent('1 cities'));
    const prague = screen.getByRole('option', { name: 'Prague' });

    type('p'); // Paris is inserted before the kept Prague element
    await fixture.whenStable();
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    const options = screen.getAllByRole('option');
    expect(options[1]).toBe(prague);
    expect(input().getAttribute('aria-activedescendant')).toBe(options[0].id);

    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fixture.detectChanges();
    expect(input().getAttribute('aria-activedescendant')).toBe(prague.id);
  });
});
