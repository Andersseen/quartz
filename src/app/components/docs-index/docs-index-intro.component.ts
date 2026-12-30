import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Sends readers who look for one component to the catalogue, above the selected guides. */
@Component({
  selector: 'app-docs-index-intro',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="mt-6 max-w-2xl text-fg-muted">
      Looking for one component?
      <a
        routerLink="/components"
        class="site-focus font-semibold text-brand underline underline-offset-4"
        >Browse all components</a
      >, with live examples and their code.
    </p>
  `,
})
export class DocsIndexIntroComponent {}
