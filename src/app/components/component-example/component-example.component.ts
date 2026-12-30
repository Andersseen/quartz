import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type Type, input, signal } from '@angular/core';
import {
  TabDirective,
  TabListDirective,
  TabPanelDirective,
  TabsDirective,
} from '@quartz-headless/primitives';
import { ExampleCodeComponent } from './example-code.component';

/**
 * One live example of a component page with its Preview and Code views. The preview stays mounted
 * while the code is shown, so an example keeps its state; the code is loaded on first use.
 */
@Component({
  selector: 'app-component-example',
  imports: [
    NgComponentOutlet,
    ExampleCodeComponent,
    TabsDirective,
    TabListDirective,
    TabDirective,
    TabPanelDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <figure class="component-example" qzTabs [value]="view()" (valueChange)="show($event)">
      <figcaption class="component-example-caption">
        <span>{{ title() }}</span>
        <span
          qzTabList
          [attr.aria-label]="title() + ' view'"
          class="flex rounded-lg border border-line bg-surface-0/60 p-0.5"
        >
          <button qzTab="preview" class="showcase-tab site-focus">Preview</button>
          <button qzTab="code" class="showcase-tab site-focus">Code</button>
        </span>
      </figcaption>
      <div qzTabPanel="preview" class="component-example-stage site-focus">
        <ng-container [ngComponentOutlet]="component()" />
      </div>
      <div qzTabPanel="code" class="site-focus">
        @if (opened()) {
          <app-example-code [source]="source()" />
        }
      </div>
    </figure>
  `,
})
export class ComponentExampleComponent {
  readonly title = input.required<string>();
  /** Example id: the registry entry that runs, and the files that `sources.ts` shows. */
  readonly source = input.required<string>();
  readonly component = input.required<Type<unknown> | null>();

  protected readonly view = signal<string | null>('preview');
  protected readonly opened = signal(false);

  protected show(view: string | null): void {
    this.view.set(view);
    if (view === 'code') this.opened.set(true);
  }
}
