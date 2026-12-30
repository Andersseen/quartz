import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import {
  SplitterContainerDirective,
  SplitterHandleDirective,
  SplitterPanelDirective,
} from '@quartz-headless/core';
import { DEMO_STYLES } from './floating.demo-styles';

@Component({
  selector: 'app-resizable-demo',
  standalone: true,
  imports: [SplitterContainerDirective, SplitterHandleDirective, SplitterPanelDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styles: DEMO_STYLES,
  template: `
    <p>
      Horizontal, 20–80 %, 10 % keyboard step. Drag the bar or focus it and use the arrow keys, Home
      and End. Double-click it or press Enter to collapse and restore.
    </p>
    <div
      class="d16-split"
      qzSplitterContainer
      [minSize]="20"
      [maxSize]="80"
      [step]="10"
      [defaultPosition]="40"
      (positionChange)="horizontal.set($event)"
    >
      <div qzSplitterPanel>Navigator</div>
      <div class="d16-handle" qzSplitterHandle aria-label="Resize navigator"></div>
      <div [qzSplitterPanel]="false">Editor</div>
    </div>
    <output>Navigator: {{ horizontal() }} %</output>

    <p>Vertical.</p>
    <div
      class="d16-split d16-split-v"
      qzSplitterContainer
      orientation="vertical"
      [minSize]="20"
      [maxSize]="80"
      [step]="5"
    >
      <div qzSplitterPanel>Preview</div>
      <div class="d16-handle" qzSplitterHandle aria-label="Resize preview"></div>
      <div [qzSplitterPanel]="false">Console</div>
    </div>

    <p>Right-to-left: the primary panel sits on the right, arrows and pointer mirror.</p>
    <div
      class="d16-split"
      dir="rtl"
      lang="ar"
      qzSplitterContainer
      [minSize]="20"
      [maxSize]="80"
      [step]="10"
    >
      <div qzSplitterPanel>الأول</div>
      <div class="d16-handle" qzSplitterHandle aria-label="تغيير الحجم"></div>
      <div [qzSplitterPanel]="false">الثاني</div>
    </div>
  `,
})
export class ResizableDemoComponent {
  readonly horizontal = signal(40);
}
