import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { QzIdGenerator } from '@quartz-headless/core';

/**
 * Application-scoped ids from `QzIdGenerator`: identical for identical server renders, kept by hydration.
 */
@Component({
  selector: 'app-field-ids',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label [attr.for]="inputId">Display name</label>
    <input [id]="inputId" [attr.aria-describedby]="hintId" />
    <p [id]="hintId">Shown on your public profile.</p>
  `,
})
export class FieldIds {
  readonly #ids = inject(QzIdGenerator);
  readonly inputId = this.#ids.next('app-display-name');
  readonly hintId = this.#ids.next('app-display-name-hint');
}
