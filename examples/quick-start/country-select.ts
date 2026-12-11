import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  SelectContentDirective,
  SelectDirective,
  SelectListboxDirective,
  SelectOptionDirective,
  SelectTriggerDirective,
} from '@quartz-headless/primitives';

const COUNTRIES: Record<string, string> = { es: 'Spain', fr: 'France', it: 'Italy' };

@Component({
  selector: 'app-country-select',
  imports: [
    SelectDirective,
    SelectTriggerDirective,
    SelectContentDirective,
    SelectListboxDirective,
    SelectOptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div qzSelect #select="qzSelect" [(value)]="country" [displayWith]="countryName">
      <button qzSelectTrigger class="country-trigger">
        {{ select.selectedLabel() || 'Choose a country' }}
      </button>
      <ng-template qzSelectContent>
        <div qzSelectListbox class="country-panel">
          <button qzSelectOption="es" class="country-option">Spain</button>
          <button qzSelectOption="fr" class="country-option">France</button>
          <button qzSelectOption="it" class="country-option">Italy</button>
        </div>
      </ng-template>
    </div>
    <p>Selected value: {{ country() ?? 'none' }}</p>
  `,
  // Consumer-owned styling: Quartz renders no CSS; these rules key on the state attributes it sets.
  // The panel is rendered in an overlay attached to <body>, outside this component, so the rules are
  // global (no view encapsulation) and scoped by class name instead.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .country-option[data-qz-highlighted] {
      background: #eef;
    }
    .country-option[data-qz-selected] {
      font-weight: 600;
    }
    .country-trigger[data-qz-open] {
      outline: 2px solid currentColor;
    }
  `,
})
export class CountrySelect {
  readonly country = signal<string | null>(null);
  // The trigger shows `displayWith(value)`; without it, it would show the raw value ("fr").
  readonly countryName = (code: string | null) => (code ? (COUNTRIES[code] ?? code) : '');
}
