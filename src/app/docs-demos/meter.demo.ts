import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  MeterDirective,
  MeterIndicatorDirective,
  MeterTrackDirective,
} from '@quartz-headless/primitives';

@Component({
  selector: 'app-meter-demo',
  standalone: true,
  imports: [MeterDirective, MeterTrackDirective, MeterIndicatorDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p><span id="storage-meter-label">Storage used</span>: {{ value() }}%</p>
    <div
      id="storage-meter"
      qzMeter
      aria-labelledby="storage-meter-label"
      [value]="value()"
      class="demo-meter"
    >
      <div qzMeterTrack class="demo-track"><div qzMeterIndicator class="demo-indicator"></div></div>
    </div>
    <button type="button" (click)="value.set(value() + 5)">Increase usage</button>`,
})
export class MeterDemoComponent {
  readonly value = signal(42);
}
