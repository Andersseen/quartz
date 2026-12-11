import { writeFile } from 'node:fs/promises';
import { test as base, expect } from '@playwright/test';
import { budgetedBrowserFixture, leaseStats } from '../../e2e/support/browser-lease';
import { describeFailure, observePage, type PageDiagnostics } from '../../e2e/support/diagnostics';
import { navigationStages } from './helpers';

/**
 * `test` for the installed-package consumer suite (0.34). Same API as `@playwright/test`, plus:
 *  - a page-budgeted worker browser (macOS WebKit stops navigating after 63 pages per process; see
 *    `e2e/support/browser-lease.ts`), reusing the docs suite's implementation;
 *  - first-failure evidence: a bounded `diagnostics.json` for every failed or timed-out test with console
 *    and page errors, failed requests, HTTP >= 400 responses, the navigation stage `boot()` reached and the
 *    browser lease (process generation, pages created). Nothing is recorded for passing tests.
 */
export const test = base.extend<{ diagnostics: PageDiagnostics }>({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- worker fixture override, typed by Playwright
  browser: budgetedBrowserFixture() as any,
  diagnostics: [
    async ({ page, browser }, use, testInfo) => {
      const record = observePage(page);
      await use(record);
      if (testInfo.status !== testInfo.expectedStatus) {
        const path = testInfo.outputPath('diagnostics.json');
        await writeFile(
          path,
          await describeFailure(page, record, testInfo, browser.version(), {
            navigationStages: navigationStages(page),
            browserLease: leaseStats(browser) ?? null,
          }),
        );
        await testInfo.attach('diagnostics.json', { path, contentType: 'application/json' });
      }
    },
    { auto: true },
  ],
});

export { expect };
