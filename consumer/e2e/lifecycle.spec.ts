import { expect, test } from './fixture';
import { leaseStats, PAGE_BUDGET } from '../../e2e/support/browser-lease';
import { boot, domIntegrity, expectHealthy, replacedNodes } from './helpers';

/**
 * Production-server lifecycle and browser lifecycle scenarios (0.34), on the existing routes of the
 * installed-package consumer. Bounded, documented workloads — not a scalability benchmark.
 */
const ROUTES = ['/forms', '/overlays', '/navigation', '/parity', '/controls', '/surface'];
const strip = (html: string) => html.replace(/ng-server-context="[^"]*"/, '');
const idsOf = (html: string) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

test.describe('browser and context lifecycle', () => {
  test('repeated /parity visits in fresh contexts stay healthy past the WebKit page threshold', async ({
    browser,
    browserName,
    baseURL,
  }) => {
    // 66 sequential contexts: beyond the 63 pages after which macOS WebKit stops navigating in one
    // process. Without the page-budgeted browser this test hangs on WebKit (0.34 §2); with it, the process
    // is replaced between contexts. Every visit must still hydrate without errors or replaced nodes.
    test.slow();
    // Engines without a page budget only need the repeated-visit health check; 20 keeps it bounded.
    const visits = Number.isFinite(PAGE_BUDGET[browserName] ?? Infinity) ? 66 : 20;
    const before = leaseStats(browser);
    for (let i = 0; i < visits; i++) {
      const context = await browser.newContext({ baseURL });
      const page = await context.newPage();
      const health = await boot(page, '/parity');
      expect(await replacedNodes(page), `visit ${i + 1}`).toEqual([]);
      await expectHealthy(page, health);
      await context.close();
    }
    const after = leaseStats(browser)!;
    expect(after.totalPages - (before?.totalPages ?? 0)).toBe(visits);
    if (Number.isFinite(PAGE_BUDGET[browserName] ?? Infinity))
      expect(after.generation, 'browser process replaced before the threshold').toBeGreaterThan(
        before?.generation ?? 1,
      );
    expect(after.pages).toBeLessThanOrEqual(PAGE_BUDGET[browserName] ?? Infinity);
  });

  test('closing a context with an open overlay and a failed assertion leaves the next context clean', async ({
    browser,
    baseURL,
  }) => {
    const first = await browser.newContext({ baseURL });
    const page = await first.newPage();
    await boot(page, '/overlays');
    await page.getByTestId('open-dialog').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    // A failed check inside the test (caught) must not leak into the next context.
    await expect(
      expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 500 }),
    ).rejects.toThrow();
    await first.close();

    const second = await browser.newContext({ baseURL });
    const next = await second.newPage();
    const health = await boot(next, '/overlays');
    await expect(next.getByRole('dialog')).toHaveCount(0);
    await expect(next.locator('[data-qz-overlay-container]')).toHaveCount(0);
    await expectHealthy(next, health);
    await second.close();
  });
});

test.describe('SSR integration under concurrency', () => {
  test('interleaved concurrent requests to several routes are each deterministic', async ({
    request,
  }) => {
    // 6 routes × 4 rounds = 24 requests in flight at once, interleaved across routes: a request-scoped
    // service leaking between renders would show up as a body that differs from its route's first one.
    const jobs = Array.from({ length: 4 }, () => ROUTES).flat();
    const bodies = await Promise.all(
      jobs.map(async (route) => {
        const response = await request.get(route);
        expect(response.status(), route).toBe(200);
        return { route, html: strip(await response.text()) };
      }),
    );
    for (const route of ROUTES) {
      const forRoute = bodies.filter((b) => b.route === route).map((b) => b.html);
      for (const html of forRoute)
        expect(html, `${route} differs between concurrent renders`).toBe(forRoute[0]);
      const ids = idsOf(forRoute[0]);
      expect(new Set(ids).size, `${route}: duplicate ids`).toBe(ids.length);
    }
  });

  test('pages rendered concurrently each hydrate onto their own server DOM', async ({
    browser,
    baseURL,
    request,
  }) => {
    const routes = ['/forms', '/overlays', '/parity', '/surface'];
    const serverIds = Object.fromEntries(
      await Promise.all(routes.map(async (r) => [r, idsOf(await (await request.get(r)).text())])),
    ) as Record<string, string[]>;
    const contexts = await Promise.all(routes.map(() => browser.newContext({ baseURL })));
    try {
      await Promise.all(
        routes.map(async (route, i) => {
          const page = await contexts[i].newPage();
          const health = await boot(page, route);
          expect(await replacedNodes(page), route).toEqual([]);
          await expectHealthy(page, health);
          const clientIds = await page.evaluate(() =>
            Array.from(document.querySelectorAll('[id]')).map((e) => e.id),
          );
          expect(
            serverIds[route].filter((id) => !clientIds.includes(id)),
            route,
          ).toEqual([]);
        }),
      );
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
    }
  });

  test('after hydration: client navigation, an overlay, and navigating away destroys it', async ({
    page,
  }) => {
    const health = await boot(page, '/forms');
    await page.getByRole('link', { name: 'Overlays' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Overlays' })).toBeVisible();
    await page.getByTestId('open-dialog').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    // History navigation is not blocked by the modal: the router leaves /overlays with the dialog open.
    await page.goBack();
    await expect(page).toHaveURL(/\/forms$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-qz-overlay-container] *')).toHaveCount(0);
    const { duplicates, dangling } = await domIntegrity(page);
    expect({ duplicates, dangling }).toEqual({ duplicates: [], dangling: [] });
    await expectHealthy(page, health);
  });
});
