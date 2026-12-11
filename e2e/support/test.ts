import { writeFile } from 'node:fs/promises';
import { test as base, expect } from '@playwright/test';
import { budgetedBrowserFixture, leaseStats } from './browser-lease';
import { describeFailure, observePage, type PageDiagnostics } from './diagnostics';

/**
 * Drop-in replacement for `@playwright/test`'s `test`: identical API, plus an automatic fixture
 * that records what the page saw and attaches `diagnostics.json` to every FAILED (or timed-out)
 * test. Specs import `{ expect, test }` from here.
 *
 * The worker's `browser` is page-budgeted (0.34, `browser-lease.ts`): macOS WebKit stops navigating after 63
 * pages in one browser process, so the process is replaced between tests before it gets there.
 */
export const test = base.extend<{ diagnostics: PageDiagnostics }>({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- worker fixture override, typed by Playwright
  browser: budgetedBrowserFixture() as any,
  diagnostics: [
    async ({ page, browser }, use, testInfo) => {
      const record = observePage(page);
      await use(record);
      if (testInfo.status !== testInfo.expectedStatus) {
        // A real file under the test's output directory, so it is uploaded with `test-results/`
        // (an attachment given only a `body` is embedded in the report instead).
        const path = testInfo.outputPath('diagnostics.json');
        await writeFile(
          path,
          await describeFailure(page, record, testInfo, browser.version(), {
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
export type { Page, Locator, Request, Route } from '@playwright/test';
