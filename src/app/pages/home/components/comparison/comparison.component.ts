import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MOVEMENT_DIRECTIVES } from 'angular-movement';
import { SectionHeadingComponent } from '../section-heading/section-heading.component';

/** One sentence per headless option for Angular; the guide has the details and the sources. */
@Component({
  selector: 'app-home-comparison',
  imports: [RouterLink, SectionHeadingComponent, ...MOVEMENT_DIRECTIVES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="comparison-title" class="section-shell">
      <div class="mx-auto max-w-6xl">
        <app-section-heading headingId="comparison-title" eyebrow="Comparison" tone="accent">
          <ng-container heading>Is Quartz the right one?</ng-container>
          Angular has several headless libraries, and the official ones are a good default.
        </app-section-heading>

        <dl
          [move]="'fade-up'"
          class="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-2"
        >
          @for (library of libraries; track library.name) {
            <div class="bg-surface-0 p-5 sm:p-6">
              <dt class="font-semibold text-fg">{{ library.name }}</dt>
              <dd class="mt-2 text-sm leading-6 text-fg-muted">{{ library.when }}</dd>
            </div>
          }
        </dl>

        <p class="mt-6 text-sm">
          <a routerLink="/docs/guides/comparison" class="site-focus link-arrow"
            >Full comparison, and when not to choose Quartz</a
          >
        </p>
      </div>
    </section>
  `,
})
export class HomeComparisonComponent {
  protected readonly libraries = [
    {
      name: 'Angular Aria',
      when: 'The official ARIA patterns, such as combobox, menu, tabs, tree and grid.',
    },
    {
      name: 'Angular CDK',
      when: 'The official low-level blocks: overlay, dialog, drag and drop, virtual scroll and table.',
    },
    {
      name: 'ng-primitives',
      when: 'The widest catalogue of the four, built on Angular CDK and Floating UI.',
    },
    {
      name: 'Quartz',
      when: 'Overlays, forms, tree, splitter, sidebar and drag and drop under one API, without Angular CDK, or as source you copy.',
    },
  ];
}
