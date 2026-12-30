import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { type OverlayPlacement } from '@quartz-headless/core';
import { TooltipDirective } from '@quartz-headless/primitives';
import { DEMO_STYLES } from './floating.demo-styles';

@Component({
  selector: 'app-tooltip-arrow-demo',
  standalone: true,
  imports: [TooltipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles:
    DEMO_STYLES +
    `
    .qz-tooltip[data-side] { background: #1e1e2a; color: #e5e5ee; padding: 0.4rem 0.7rem; border-radius: 6px; font-size: 0.85rem; }
    .qz-tooltip[data-side]::after { content: ''; position: absolute; width: 8px; height: 8px; background: inherit; transform: rotate(45deg); }
    .qz-tooltip[data-side='top']::after { bottom: -4px; left: var(--qz-arrow-x); }
    .qz-tooltip[data-side='bottom']::after { top: -4px; left: var(--qz-arrow-x); }
    .qz-tooltip[data-side='left']::after { right: -4px; top: var(--qz-arrow-y); }
    .qz-tooltip[data-side='right']::after { left: -4px; top: var(--qz-arrow-y); }
    .qz-tooltip[data-qz-arrow='hidden']::after { display: none; }
  `,
  template: `
    <div class="d16">
      @for (p of placements; track p) {
        <button
          type="button"
          [qzTooltip]="p + ' tooltip'"
          [tooltipPlacement]="p"
          [tooltipArrowSize]="8"
          [tooltipArrowPadding]="6"
        >
          Arrow {{ labels[p] }}
        </button>
      }
    </div>
    <div class="d16">
      <button
        type="button"
        [qzTooltip]="rich"
        tooltipPlacement="bottom"
        [tooltipArrowSize]="10"
        #tip="qzTooltip"
      >
        Template content
      </button>
      <output>Resolved placement: {{ tip.resolvedPlacement() ?? '—' }}</output>
    </div>
    <ng-template #rich let-arrow="arrow" let-placement="placement">
      <div class="d16-surface">
        Arrow is on the <strong>{{ arrow()?.edge ?? '—' }}</strong> edge ({{ placement() }})
        @if (arrow()?.available) {
          <i
            class="d16-arrow"
            [style.left.px]="arrow()!.offset"
            [style.top.px]="arrow()!.edge === 'top' ? -6 : null"
            [style.bottom.px]="arrow()!.edge === 'bottom' ? -6 : null"
          ></i>
        }
      </div>
    </ng-template>
  `,
})
export class TooltipArrowDemoComponent {
  readonly placements: readonly OverlayPlacement[] = ['top', 'bottom', 'left', 'right'];
  readonly labels: Record<string, string> = {
    top: 'above',
    bottom: 'below',
    left: 'before',
    right: 'after',
  };
}
