import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import { OverlayTriggerDirective } from '@quartz-headless/core';

/**
 * Core only: `@quartz-headless/core` positions the panel, toggles it from the trigger and dismisses
 * it on Escape or an outside click. No Primitives, no Angular Forms.
 */
@Component({
  selector: 'app-filters-popover',
  imports: [OverlayTriggerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="filters-trigger"
      qzOverlayTrigger
      [overlayTemplate]="panel"
      placement="bottom-start"
      aria-haspopup="dialog"
      (opened)="open.set(true)"
      (closed)="open.set(false)"
    >
      Filters
    </button>
    <p>Panel {{ open() ? 'open' : 'closed' }}</p>

    <ng-template #panel>
      <div class="filters-panel" role="dialog" aria-label="Filters">
        <label><input type="checkbox" /> In stock</label>
        <label><input type="checkbox" /> On sale</label>
      </div>
    </ng-template>
  `,
  // Consumer-owned styling. The panel lives in an overlay attached to <body>.
  encapsulation: ViewEncapsulation.None,
  styles: `
    .filters-panel {
      display: grid;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid #ccc;
      background: #fff;
    }
  `,
})
export class FiltersPopover {
  readonly open = signal(false);
}
