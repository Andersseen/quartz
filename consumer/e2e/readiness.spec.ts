import { expect, test } from './fixture';
import type { Route } from '@playwright/test';
import { boot, readinessState, replacedNodes } from './helpers';

/**
 * Regression coverage for the 0.34 consumer readiness contract (`boot()` in helpers.ts). These tests prove
 * the contract itself: a page is "ready" only when the client has taken over the server DOM, never because
 * server markup looks bootstrapped or because the network went quiet.
 *
 * Negative cases narrow `timeout` so an expected failure is reported quickly; no positive path changes a
 * timeout.
 */
const QUICK = 2500;

test.describe('consumer readiness contract', () => {
  test('server-rendered ng-version alone is not readiness', async ({ page, request }) => {
    const html = await (await request.get('/parity')).text();
    // The raw SSR document already looks "bootstrapped" to the pre-0.34 check …
    expect(html).toMatch(/<app-root[^>]*ng-version="/);
    // … and carries the markers the client removes when it takes over.
    expect(html.match(/\sngh="/g)?.length ?? 0).toBeGreaterThan(0);
    expect(html.match(/\sjsaction="/g)?.length ?? 0).toBeGreaterThan(0);

    // Without application scripts the SSR page keeps ng-version but is never hydrated.
    await page.route('**/*.js', (route) => route.abort());
    await expect(boot(page, '/parity', { timeout: QUICK })).rejects.toThrow(
      /consumer readiness: \/parity was not hydrated/,
    );
    const state = await readinessState(page);
    expect(state).toMatchObject({ consumerSsr: true, ngVersion: true, hydrated: false });
    expect(state.pendingHosts).toBeGreaterThan(0);
  });

  test('delayed hydration is waited for, never reported early', async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const delayed: Route[] = [];
    await page.route(/\/main-[^/]*\.js$/, async (route) => {
      delayed.push(route);
      await held;
      await route.continue();
    });
    let settled = false;
    const booting = boot(page, '/parity').then((health) => {
      settled = true;
      return health;
    });
    // The server document is on screen while the main bundle is held …
    await expect.poll(() => delayed.length).toBeGreaterThan(0);
    // The bundle can be requested (preload) before the document commits: poll across the navigation.
    await expect
      .poll(async () => (await readinessState(page).catch(() => undefined))?.consumerSsr)
      .toBe(true);
    // … and still not hydrated, so boot() must still be waiting.
    expect((await readinessState(page)).hydrated).toBe(false);
    expect(settled).toBe(false);
    release();
    await booting;
    expect((await readinessState(page)).hydrated).toBe(true);
  });

  test('background network activity does not block an otherwise ready page', async ({ page }) => {
    // A request that never completes. The pre-0.34 contract waited for `networkidle`, which such a
    // request can postpone indefinitely; readiness must not depend on it.
    let started = false;
    let ended = false;
    await page.route('**/__quartz-background', () => {
      started = true; // never fulfilled
    });
    page.on('requestfinished', (r) => r.url().endsWith('/__quartz-background') && (ended = true));
    page.on('requestfailed', (r) => r.url().endsWith('/__quartz-background') && (ended = true));
    await page.addInitScript(() => void fetch('/__quartz-background').catch(() => undefined));
    await boot(page, '/forms');
    expect((await readinessState(page)).hydrated).toBe(true);
    // Ready while the request is provably still in flight.
    expect({ started, ended }).toEqual({ started: true, ended: false });
  });

  test('missing or failed hydration fails explicitly', async ({ page }) => {
    await page.route(/\/main-[^/]*\.js$/, (route) => route.fulfill({ status: 500, body: 'boom' }));
    await expect(boot(page, '/forms', { timeout: QUICK })).rejects.toThrow(
      /consumer readiness: \/forms was not hydrated/,
    );
  });

  test('route errors are reported, not waited on', async ({ page }) => {
    await expect(
      boot(page, '/quartz-route-that-does-not-exist', { timeout: QUICK }),
    ).rejects.toThrow(/consumer readiness: HTTP status/);
  });

  test('an undeclared redirect fails; a declared one is accepted', async ({ page, context }) => {
    // `/` redirects to `/forms` on the server (302).
    await expect(boot(page, '/', { timeout: QUICK })).rejects.toThrow(
      /consumer readiness: unexpected final path for \//,
    );
    const second = await context.newPage();
    await boot(second, '/', { path: '/forms', heading: 'Forms' });
  });

  test('hydration-node identity checks stay meaningful', async ({ page }) => {
    await boot(page, '/parity');
    const recorded = await page.evaluate(
      () => (window as unknown as { __ssrNodes?: Element[] }).__ssrNodes?.length ?? 0,
    );
    expect(recorded, 'server nodes recorded before hydration').toBeGreaterThan(10);
    expect(await replacedNodes(page)).toEqual([]);
    // Replacing one server node must be detected: the check is not vacuous.
    await page.evaluate(() => {
      const h1 = document.querySelector('h1')!;
      h1.replaceWith(h1.cloneNode(true));
    });
    expect((await replacedNodes(page)).some((node) => node.startsWith('h1'))).toBe(true);
  });
});
