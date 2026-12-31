/// <reference types="vitest" />
import analog from '@analogjs/platform';
import { doqPrerenderRoutes } from '@doqs/analog/config';
import { doqContent } from '@doqs/analog/content';
import { doqDeterministicMarkdown, doqSequentialBuilds } from '@doqs/analog/vite';
import { doqPaths } from './src/doq.paths';
import { CATALOGUE, componentPath } from './src/app/site/catalogue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig(() => ({
  publicDir: 'public',
  server: {
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    // Resolves ::source, ::include and [[api:]] from src/authoring into src/content before Analog loads pages.
    doqContent(),
    analog({
      // Static prerendering: every route in `prerender.routes` becomes plain HTML that hydrates
      // on the client, so Cloudflare Pages serves files only (no SSR worker).
      ssr: true,
      static: true,
      content: { highlighter: 'prism' },
      prerender: {
        routes: async () => [
          '/',
          '/components',
          '/404.html',
          ...CATALOGUE.map(componentPath),
          // Browser-contract fixtures driven by Playwright (unstyled, not linked from the site).
          '/e2e-forms',
          '/e2e-floating',
          '/e2e-layers',
          '/e2e-focus-loss',
          '/e2e-selection',
          '/e2e-range',
          '/e2e-calendar',
          '/e2e-navigation',
          '/e2e-feedback',
          '/e2e-floating-016',
          ...doqPrerenderRoutes(doqPaths),
        ],
      },
    }),
    // Renders Markdown one file at a time so duplicate-heading ids are identical between builds.
    doqDeterministicMarkdown(),
    // Client, then SSR: Analog before 2.9.4 builds both at once and can ship components that were
    // never compiled ("JIT compiler unavailable"; see docs/releases/0.17-acceptance.md).
    doqSequentialBuilds(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@quartz-headless/core': resolve(__dirname, 'packages/core/src/public-api.ts'),
      '@quartz-headless/primitives/forms': resolve(
        __dirname,
        'packages/primitives/forms/src/public-api.ts',
      ),
      '@quartz-headless/primitives': resolve(__dirname, 'packages/primitives/src/public-api.ts'),
    },
  },
}));
