import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type { RouteMeta } from '@analogjs/router';

export const routeMeta: RouteMeta = { title: 'Page not found · Quartz Headless' };

/**
 * Unknown URLs. The build prerenders it as `404.html` (see scripts/finalize-404.mjs), which
 * Cloudflare Pages serves with status 404; inside the application the router shows it directly.
 * The prerendered copy runs no JavaScript, so everything here must work as plain HTML.
 */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main
      id="main-content"
      class="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-20"
    >
      <p class="text-sm font-semibold tracking-[0.16em] text-brand uppercase">Error 404</p>
      <h1 class="mt-3 text-4xl font-extrabold tracking-tight text-fg md:text-6xl">
        Page not found
      </h1>
      <p class="mt-5 text-base leading-7 text-fg-muted sm:text-lg sm:leading-8">
        This address does not exist, or the page has moved.
      </p>
      <nav aria-label="Where to go next" class="mt-8">
        <ul class="flex flex-wrap gap-x-6 gap-y-3">
          @for (link of links; track link.path) {
            <li>
              <a
                [routerLink]="link.path"
                class="inline-flex min-h-10 items-center font-semibold text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >{{ link.label }}</a
              >
            </li>
          }
        </ul>
      </nav>
    </main>
  `,
})
export default class NotFoundPage {
  protected readonly links = [
    { path: '/', label: 'Home' },
    { path: '/components', label: 'Component catalogue' },
    { path: '/docs', label: 'Documentation' },
  ];

  constructor() {
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }
}
