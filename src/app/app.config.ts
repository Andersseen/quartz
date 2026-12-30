import {
  ApplicationConfig,
  provideZonelessChangeDetection,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideContent, withMarkdownRenderer } from '@analogjs/content';
import { provideFileRouter, requestContextInterceptor, withExtraRoutes } from '@analogjs/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { DoqIndexComponent, defineDoqConfig, doqRoutes, provideDoq } from '@doqs/analog';
import { provideVoltTheme } from '@voltui/components';
import { provideMovement } from 'angular-movement';
import { DocsIndexIntroComponent } from './components/docs-index/docs-index-intro.component';
import { doqPaths } from '../doq.paths';
import { DOC_DEMOS } from './docs-demos/registry';
import { DOC_PLAYGROUNDS } from './docs-playgrounds/registry';

const doqConfig = defineDoqConfig({
  ...doqPaths,
  demos: DOC_DEMOS,
  playgrounds: DOC_PLAYGROUNDS,
  search: { enabled: true },
  // The root shell renders the page's `main` around the version bar and the document.
  landmark: 'host',
  presentation: {
    documentationLabel: 'Quartz Headless docs',
    indexTitle: 'Quartz Headless documentation',
    indexDescription:
      'Unstyled, accessible Angular primitives: you own the styles, Quartz owns the behaviour. Guides, live examples and the API reference for @quartz-headless/core and @quartz-headless/primitives.',
    pageTitleSuffix: 'Quartz Headless',
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideFileRouter(
      withExtraRoutes([
        // The documentation index lists a short selection; Doqs would list all 420 documents.
        {
          path: 'docs',
          pathMatch: 'full',
          component: DoqIndexComponent,
          providers: [
            provideDoq({
              ...doqConfig,
              contentDirectory: 'docs-index',
              slots: { indexAfterIntro: DocsIndexIntroComponent },
            }),
          ],
        },
        ...doqRoutes(doqConfig),
        // One page per component (playground, examples, install). Registered explicitly, like the
        // fixtures below, so the production static router never reaches the JIT fallback.
        {
          path: 'components/:slug',
          loadComponent: () =>
            import('./pages/component-detail.page').then((module) => module.default),
        },
        // Playwright fixtures must use statically compiled lazy components. Analog's discovered
        // route components can reach Angular's runtime JIT fallback in the production static
        // router when their module is first activated, leaving the prerendered fixture inert.
        {
          path: 'e2e-forms',
          loadComponent: () => import('./pages/e2e-forms.page').then((module) => module.default),
        },
        {
          path: 'e2e-floating',
          loadComponent: () => import('./pages/e2e-floating.page').then((module) => module.default),
        },
        {
          path: 'e2e-layers',
          loadComponent: () => import('./pages/e2e-layers.page').then((module) => module.default),
        },
        {
          path: 'e2e-focus-loss',
          loadComponent: () =>
            import('./pages/e2e-focus-loss.page').then((module) => module.default),
        },
        {
          path: 'e2e-range',
          loadComponent: () => import('./pages/e2e-range.page').then((module) => module.default),
        },
        {
          path: 'e2e-selection',
          loadComponent: () =>
            import('./pages/e2e-selection.page').then((module) => module.default),
        },
        {
          path: 'e2e-calendar',
          loadComponent: () =>
            import('./pages/e2e-calendar.page').then((module) => module.E2eCalendarPage),
        },
        {
          path: 'e2e-feedback',
          loadComponent: () => import('./pages/e2e-feedback.page').then((module) => module.default),
        },
        {
          path: 'e2e-floating-016',
          loadComponent: () =>
            import('./pages/e2e-floating-016.page').then((module) => module.default),
        },
        {
          path: 'e2e-navigation',
          loadComponent: () =>
            import('./pages/e2e-navigation.page').then((module) => module.default),
        },
      ]),
    ),
    provideContent(withMarkdownRenderer()),
    provideDoq(doqConfig),
    provideHttpClient(withInterceptors([requestContextInterceptor])),
    provideClientHydration(withEventReplay()),
    provideVoltTheme({ color: 'dusk', style: 'sharp', dark: true }),
    provideMovement({
      duration: 580,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    }),
  ],
};
