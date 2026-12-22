import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { ComboboxContentDirective } from './combobox-content.directive';
import { ComboboxInputDirective } from './combobox-input.directive';
import { ComboboxListboxDirective } from './combobox-listbox.directive';
import { ComboboxOptionDirective } from './combobox-option.directive';
import { ComboboxDirective } from './combobox.directive';

@Component({
  imports: [
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxContentDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzCombobox [options]="['a']">
      <input aria-label="City" qzComboboxInput />
      <ng-template qzComboboxContent>
        <div data-testid="wrapper">
          @if (ready()) {
            <ul qzComboboxListbox aria-label="Cities">
              <li qzComboboxOption="a">a</li>
            </ul>
          } @else {
            Loading
          }
        </div>
      </ng-template>
    </div>
  `,
})
class Host {
  readonly ready = signal(true);
}

/** `aria-controls` must resolve to the listbox, and no other element may carry the same id. */
function expectListboxOwnsControlledId(): void {
  const id = screen.getByRole('combobox').getAttribute('aria-controls')!;
  expect(document.getElementById(id)).toBe(screen.getByRole('listbox'));
  expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
}

describe('Combobox popup with a wrapped listbox', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  it('gives the controlled id to the listbox only, on every opening', async () => {
    const { fixture } = await render(Host);
    const input = screen.getByRole('combobox');
    for (let opening = 0; opening < 2; opening++) {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      await fixture.whenStable();
      expectListboxOwnsControlledId();
      fireEvent.keyDown(input, { key: 'Escape' });
      await fixture.whenStable();
      expect(input).not.toHaveAttribute('aria-controls');
    }
  });

  it('hands the id over when the listbox renders after the popup opened', async () => {
    const { fixture } = await render(Host);
    fixture.componentInstance.ready.set(false);
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    await fixture.whenStable();
    fixture.componentInstance.ready.set(true);
    await fixture.whenStable();
    expectListboxOwnsControlledId();
  });
});
