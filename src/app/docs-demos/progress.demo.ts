import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  ProgressDirective,
  ProgressIndicatorDirective,
  ProgressTrackDirective,
} from '@quartz-headless/primitives';

@Component({
  selector: 'app-progress-demo',
  standalone: true,
  imports: [ProgressDirective, ProgressTrackDirective, ProgressIndicatorDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span id="upload-progress-label">Upload progress</span>
    <div
      id="upload-progress"
      aria-labelledby="upload-progress-label"
      qzProgress
      [value]="value()"
      aria-valuetext="{{ value() }} percent"
      class="demo-meter"
    >
      <div qzProgressTrack class="demo-track">
        <div qzProgressIndicator class="demo-indicator"></div>
      </div>
    </div>
    <button type="button" (click)="next()">Advance progress</button
    ><button type="button" (click)="value.set(null)">Indeterminate</button>`,
})
export class ProgressDemoComponent {
  readonly value = signal<number | null>(35);
  next(): void {
    const current = this.value();
    this.value.set(current === null ? 0 : Math.min(100, current + 10));
  }
}
