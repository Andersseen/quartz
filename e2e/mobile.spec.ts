import { devices } from '@playwright/test';
import { expect, test } from './support/test';
import { gotoReady } from './support/readiness';

test.describe('every public page on a 360 px phone', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'one layout pass over 469 pages');

  /**
   * API symbol pages are static text: they are measured without JavaScript, which keeps the walk
   * over the whole sitemap short. The rest (guides, demos, playgrounds) are measured running.
   */
  for (const [group, javaScriptEnabled] of [
    ['API reference', false],
    ['all other pages', true],
  ] as const) {
    test(`${group}: no page scrolls sideways`, async ({ browser, request, baseURL }) => {
      test.setTimeout(180_000);
      const sitemap = await (await request.get('/sitemap.xml')).text();
      const paths = [...sitemap.matchAll(/<loc>https:\/\/[^/]+([^<]+)<\/loc>/g)]
        .map((match) => match[1])
        .filter((path) => /^\/docs\/reference\/api\/./.test(path) !== javaScriptEnabled);
      expect(paths.length).toBeGreaterThan(100);

      const context = await browser.newContext({
        baseURL,
        javaScriptEnabled,
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
      });
      const wide: string[] = [];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          const page = await context.newPage();
          for (let path = paths.shift(); path; path = paths.shift()) {
            if (javaScriptEnabled) await gotoReady(page, path, { path: /./ });
            else await page.goto(path, { waitUntil: 'load' });
            const width = await page.evaluate(() => document.documentElement.scrollWidth);
            if (width > 360) wide.push(`${path} is ${width}px wide`);
          }
        }),
      );
      await context.close();
      expect(wide).toEqual([]);
    });
  }
});

test('wide tables scroll on their own and keep readable columns', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await gotoReady(page, '/docs/reference/packages-and-versions/', { path: /./ });
  const table = page.locator('.doq-markdown table').first();
  const size = await table.evaluate((element) => ({
    own: element.scrollWidth,
    shown: element.clientWidth,
    overflow: getComputedStyle(element).overflowX,
  }));
  expect(size.overflow).toBe('auto');
  expect(size.own).toBeGreaterThan(size.shown);
});

test('the search button shows its shortcut only where there is a keyboard', async ({
  browser,
  browserName,
  page,
  baseURL,
}) => {
  await gotoReady(page, '/docs/primitives/select/', { path: /./ });
  await expect(page.locator('.doq-search-trigger kbd').first()).toBeVisible();
  test.skip(browserName === 'firefox', 'Playwright cannot emulate a touch screen in Firefox');
  const { defaultBrowserType: _type, ...phone } = devices['iPhone 13'];
  const context = await browser.newContext({ ...phone, baseURL });
  const touch = await context.newPage();
  await gotoReady(touch, '/docs/primitives/select/', { path: /./ });
  await expect(touch.locator('.doq-search-trigger').first()).toBeAttached();
  await expect(touch.locator('.doq-search-trigger kbd').first()).toBeHidden();
  await context.close();
});
