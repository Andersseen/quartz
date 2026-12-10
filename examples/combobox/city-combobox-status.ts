import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  ComboboxStatusDirective,
} from '@quartz-headless/primitives';

/**
 * Unreleased: 0.17.0 candidate only. `ComboboxStatusDirective` (`qzComboboxStatus`) does not exist
 * in the published 0.16.0: this file does not compile against it. Quartz decides WHEN the status
 * changes; the words are yours (and localizable).
 */
@Component({
  selector: 'app-city-combobox-status',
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
    <label for="city-input">City</label>
    <div qzCombobox #combo="qzCombobox" [options]="cities" [(value)]="selected">
      <input id="city-input" qzComboboxInput />
      <p qzComboboxStatus #status="qzComboboxStatus" class="visually-hidden">
        @switch (status.status()) {
          @case ('empty') {
            No cities found
          }
          @case ('results') {
            {{ status.count() }} {{ status.count() === 1 ? 'city' : 'cities' }} available
          }
        }
      </p>
      <ng-template qzComboboxContent>
        <ul qzComboboxListbox class="city-list">
          @for (city of combo.filteredOptions(); track city) {
            <li [qzComboboxOption]="city">{{ city }}</li>
          }
        </ul>
      </ng-template>
    </div>
    <p>Selected: {{ selected() ?? 'none' }}</p>
  `,
  // Consumer-owned styling, including your own visually-hidden utility.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .city-list [data-qz-active] {
      background: #eef;
    }
  `,
})
export class CityComboboxStatus {
  readonly cities = ['Madrid', 'Paris', 'Prague', 'Porto', 'Lisbon'];
  readonly selected = signal<string | null>(null);
}
