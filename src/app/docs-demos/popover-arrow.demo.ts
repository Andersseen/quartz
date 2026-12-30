import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { type OverlayArrowGeometry, type OverlayPlacement } from '@quartz-headless/core';
import { PopoverDirective, PopoverTriggerDirective } from '@quartz-headless/primitives';
import { DEMO_STYLES } from './floating.demo-styles';

@Component({
  selector: 'app-popover-arrow-demo',
  standalone: true,
  imports: [PopoverTriggerDirective, PopoverDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: DEMO_STYLES,
  template: `
    <div class="d16">
      @for (p of placements; track p) {
        <button
          type="button"
          qzPopoverTrigger
          [popover]="tpl"
          [placement]="p"
          [arrowSize]="10"
          [arrowPadding]="8"
          [closeOnEscape]="true"
        >
          Arrow {{ labels[p] }}
        </button>
      }
    </div>
    <ng-template #tpl let-arrow="arrow" let-placement="placement">
      <div qzPopover class="d16-surface">
        <p>
          Placed <strong>{{ placement() }}</strong
          >.
        </p>
        <button type="button">Interactive content</button>
        @if (arrow()?.available) {
          <i class="d16-arrow" [style]="arrowStyle(arrow()!)"></i>
        }
      </div>
    </ng-template>
  `,
})
export class PopoverArrowDemoComponent {
  readonly placements: readonly OverlayPlacement[] = ['top', 'bottom', 'left', 'right'];
  readonly labels: Record<string, string> = {
    top: 'above',
    bottom: 'below',
    left: 'before',
    right: 'after',
  };

  /** Pins the arrow to the surface edge facing the anchor, at the computed cross-axis offset. */
  arrowStyle(arrow: OverlayArrowGeometry): Record<string, string> {
    const along = `${arrow.offset ?? 0}px`;
    return {
      [arrow.edge]: '-6px',
      [arrow.axis === 'x' ? 'left' : 'top']: along,
    };
  }
}
