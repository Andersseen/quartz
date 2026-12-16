import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  ComboboxAnchorDirective,
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
  ComboboxTriggerDirective,
} from '@quartz-headless/primitives';

/**
 * Unreleased: 0.19.0 development only. `ComboboxAnchorDirective` (`qzComboboxAnchor`) does not exist
 * in the published 0.17.0: this file does not compile against it. The popup is positioned against,
 * and as wide as, the whole field; the `<input>` stays the one `role="combobox"`.
 */
@Component({
  selector: 'app-city-field-anchor',
  imports: [
    ComboboxDirective,
    ComboboxAnchorDirective,
    ComboboxInputDirective,
    ComboboxTriggerDirective,
    ComboboxContentDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzCombobox #combo="qzCombobox" [options]="cities" [(value)]="selected">
      <div qzComboboxAnchor class="city-field">
        <span aria-hidden="true">City</span>
        <input qzComboboxInput aria-label="City" />
        <button qzComboboxTrigger type="button" aria-label="Show cities">▾</button>
      </div>
      <ng-template qzComboboxContent>
        <ul qzComboboxListbox aria-label="City results" class="city-list">
          @for (city of combo.filteredOptions(); track city) {
            <li [qzComboboxOption]="city">{{ city }}</li>
          }
        </ul>
      </ng-template>
    </div>
    <p>Selected: {{ selected() ?? 'none' }}</p>
  `,
  // Consumer-owned styling.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .city-field {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 20rem;
      padding: 0.25rem 0.75rem;
      border: 1px solid #767676;
    }
    .city-field input {
      flex: 1;
      min-width: 0;
      border: 0;
    }
    .city-list {
      margin: 0;
      padding: 0;
      list-style: none;
      background: Canvas;
      border: 1px solid #767676;
    }
  `,
})
export class CityFieldAnchor {
  readonly cities = ['Lisbon', 'Lima', 'Madrid', 'Malmo'];
  readonly selected = signal<string | null>(null);
}
