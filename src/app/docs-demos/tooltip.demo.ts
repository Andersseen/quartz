import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TooltipDirective, type TooltipPlacement } from '@quartz-headless/primitives';

@Component({
  selector: 'app-tooltip-demo',
  imports: [TooltipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tooltip.demo.html',
})
export class TooltipDemoComponent {
  readonly placements: { label: string; value: TooltipPlacement }[] = [
    { label: 'Top', value: 'top' },
    { label: 'Bottom', value: 'bottom' },
    { label: 'Left', value: 'left' },
    { label: 'Right', value: 'right' },
  ];
}
