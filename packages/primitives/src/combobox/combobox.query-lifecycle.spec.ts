import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { ComboboxContentDirective } from './combobox-content.directive';
import { ComboboxInputDirective } from './combobox-input.directive';
import { ComboboxListboxDirective } from './combobox-listbox.directive';
import { ComboboxOptionDirective } from './combobox-option.directive';
import { ComboboxDirective } from './combobox.directive';

interface City {
  id: number;
  name: string;
}

@Component({
  standalone: true,
  imports: [
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxContentDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      qzCombobox
      #combo="qzCombobox"
      [options]="cities()"
      [displayWith]="display"
      [compareWith]="same"
      [(value)]="value"
      (valueChangeCommitted)="commits.push($event?.name ?? null)"
      (queryChanged)="queries.push($event)"
    >
      <input aria-label="City" qzComboboxInput />
      <ng-template qzComboboxContent>
        <ul qzComboboxListbox aria-label="Cities">
          @for (city of combo.filteredOptions(); track city.id) {
            <li [qzComboboxOption]="city">{{ city.name }}</li>
          }
        </ul>
      </ng-template>
    </div>
  `,
})
class Host {
  readonly cities = signal<City[]>([
    { id: 1, name: 'Lisbon' },
    { id: 2, name: 'Lima' },
    { id: 3, name: 'Madrid' },
  ]);
  readonly value = signal<City | null>(null);
  readonly commits: (string | null)[] = [];
  readonly queries: string[] = [];
  readonly display = (city: City) => city.name;
  readonly same = (a: City, b: City) => a.id === b.id;
}

describe('Combobox — committed selection vs query', () => {
  afterEach(() => {
    document.querySelectorAll('[data-qz-overlay-container]').forEach((el) => el.remove());
  });

  const input = () => screen.getByRole('combobox') as HTMLInputElement;

  async function selectLisbon() {
    const view = await render(Host);
    input().focus();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getAllByRole('option').length).toBe(3));
    fireEvent.click(screen.getByRole('option', { name: 'Lisbon' }));
    await view.fixture.whenStable();
    expect(input().value).toBe('Lisbon');
    return view;
  }

  function edit(value: string, caret: number): void {
    input().value = value;
    input().setSelectionRange(caret, caret);
    fireEvent.input(input());
  }

  it('keeps the typed text and caret when editing the end of a selected label', async () => {
    const { fixture } = await selectLisbon();
    edit('Lisbonx', 7);
    await fixture.whenStable();
    expect(input().value).toBe('Lisbonx');
    expect(input().selectionStart).toBe(7);
    expect(fixture.componentInstance.value()).toBeNull();
  });

  it('keeps the caret when editing the middle of a selected label', async () => {
    const { fixture } = await selectLisbon();
    edit('Lixsbon', 3);
    await fixture.whenStable();
    expect(input().value).toBe('Lixsbon');
    expect(input().selectionStart).toBe(3);
  });

  it('keeps the query after Backspace and emits one cleared commit', async () => {
    const { fixture } = await selectLisbon();
    edit('Lisbo', 5);
    await fixture.whenStable();
    expect(input().value).toBe('Lisbo');
    expect(fixture.componentInstance.commits).toEqual(['Lisbon', null]);
  });

  it('commits another option and shows its label', async () => {
    const { fixture } = await selectLisbon();
    edit('Mad', 3);
    await fixture.whenStable();
    await waitFor(() => expect(screen.getAllByRole('option').length).toBe(1));
    fireEvent.click(screen.getByRole('option', { name: 'Madrid' }));
    await fixture.whenStable();
    expect(input().value).toBe('Madrid');
    expect(fixture.componentInstance.value()?.id).toBe(3);
  });

  it('still writes the label when the value is replaced programmatically', async () => {
    const { fixture } = await selectLisbon();
    fixture.componentInstance.value.set({ id: 3, name: 'Madrid' });
    await fixture.whenStable();
    expect(input().value).toBe('Madrid');
    fixture.componentInstance.value.set(null);
    await fixture.whenStable();
    expect(input().value).toBe('');
  });

  it('does not rewrite the input when the parent clears the value in response to typing', async () => {
    const { fixture } = await selectLisbon();
    edit('Lisbonx', 7);
    fixture.componentInstance.value.set(null);
    await fixture.whenStable();
    expect(input().value).toBe('Lisbonx');
  });
});
