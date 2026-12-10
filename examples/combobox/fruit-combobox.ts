import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  ComboboxContentDirective,
  ComboboxDirective,
  ComboboxInputDirective,
  ComboboxListboxDirective,
  ComboboxOptionDirective,
} from '@quartz-headless/primitives';

/** An editable combobox with built-in filtering. Works with the published and candidate versions. */
@Component({
  selector: 'app-fruit-combobox',
  imports: [
    ComboboxDirective,
    ComboboxInputDirective,
    ComboboxContentDirective,
    ComboboxListboxDirective,
    ComboboxOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label for="fruit-input">Fruit</label>
    <div qzCombobox #combo="qzCombobox" [options]="fruits" [(value)]="selected">
      <input id="fruit-input" qzComboboxInput />
      <ng-template qzComboboxContent>
        <ul qzComboboxListbox class="fruit-list">
          @for (fruit of combo.filteredOptions(); track fruit) {
            <li [qzComboboxOption]="fruit">{{ fruit }}</li>
          } @empty {
            <li class="fruit-empty">No fruit matches</li>
          }
        </ul>
      </ng-template>
    </div>
    <p>Selected: {{ selected() ?? 'none' }}</p>
  `,
  // Consumer-owned styling: the list renders in an overlay attached to <body>.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .fruit-list [data-qz-active] {
      background: #eef;
    }
  `,
})
export class FruitCombobox {
  readonly fruits = ['Apple', 'Apricot', 'Banana', 'Grape', 'Orange'];
  readonly selected = signal<string | null>(null);
}
