import type { Browser, BrowserContext, BrowserType } from '@playwright/test';

/**
 * Page budget per browser process (0.34). Shared by the docs-site and installed-package consumer suites.
 *
 * Measured defect (docs/roadmap/0.34-consumer-runtime-reliability.md §2): the macOS WebKit build driven by
 * Playwright 1.59 (`webkit-2272`, also `webkit-2287`) stops navigating after 63 pages have been created in one
 * browser process. The 64th page's `page.goto` never issues its request (no network entry in the trace) and a
 * `browserContext.close` that follows can hang indefinitely. It does not depend on contexts (one context with
 * 64 sequential pages hangs too), on Quartz, Angular, SSR, the server, keep-alive, `localhost` or CPU load —
 * a static HTML page on `127.0.0.1` reproduces it. Load only decides WHICH test opens the 64th page, which is
 * why every local run since 0.31 lost exactly one WebKit test per worker browser.
 *
 * Mitigation, not a retry: the worker-scoped `browser` fixture hands the runner a stable handle whose
 * `newContext` is served by the current real browser; once that browser has created `budget` pages, new
 * contexts go to a freshly launched one. The retired process closes independently, once it has no
 * contexts left. Waiting for that close during test setup can consume a test's entire timeout on CI.
 */
export const PAGE_BUDGET: Readonly<Record<string, number>> = {
  // Well below the measured 63: a single test may open several pages before the next check.
  webkit: 40,
};

export interface BrowserLeaseStats {
  /** 1 for the first browser of the worker, +1 per relaunch. */
  generation: number;
  /** Pages created in the current browser process. */
  pages: number;
  /** Pages created in all browser processes of this worker. */
  totalPages: number;
  budget: number;
}

const LEASE = Symbol('quartz.browserLease');

/** Statistics of the lease behind a fixture-provided browser, or undefined for a plain browser. */
export function leaseStats(browser: Browser): BrowserLeaseStats | undefined {
  return (browser as unknown as { [LEASE]?: () => BrowserLeaseStats })[LEASE]?.();
}

/**
 * Wrap `launch` in a page-budgeted lease. `launch` must start a NEW browser process each time it is called.
 * The returned object is a proxy of the current real browser; `newContext`/`newPage` (to count pages and
 * move to a fresh process) and `close` (to close every process of the lease) are intercepted.
 */
export async function leaseBrowser(
  launch: () => Promise<Browser>,
  budget = Number.POSITIVE_INFINITY,
): Promise<Browser> {
  interface Slot {
    browser: Browser;
    open: Set<BrowserContext>;
    opening: number;
    closing?: Promise<void>;
  }
  const start = async (): Promise<Slot> => ({
    browser: await launch(),
    open: new Set(),
    opening: 0,
  });
  let current = await start();
  /** Replaced browsers that still have open contexts; each closes when its last context closes. */
  const retired = new Set<Slot>();
  let generation = 1;
  let pages = 0;
  let totalPages = 0;
  let replacement: Promise<void> | undefined;

  const closeRetired = (slot: Slot, reason: string): Promise<void> => {
    slot.closing ??= slot.browser
      .close({ reason })
      .catch(() => undefined)
      .finally(() => retired.delete(slot));
    return slot.closing;
  };

  const drain = (slot: Slot) => {
    if (retired.has(slot) && slot.opening === 0 && slot.open.size === 0) {
      void closeRetired(slot, 'Page budget reached; a fresh browser process continues the run.');
    }
  };

  const track = (slot: Slot, context: BrowserContext) => {
    slot.open.add(context);
    context.on('page', () => {
      if (slot === current) pages++;
      totalPages++;
    });
    context.on('close', () => {
      slot.open.delete(context);
      drain(slot);
    });
    return context;
  };

  // A context already open in the old process keeps working there (pages it creates are not
  // re-routed); only NEW contexts move to the fresh process.
  const renew = async () => {
    const previous = current;
    current = await start();
    generation++;
    pages = 0;
    retired.add(previous);
    drain(previous);
  };

  const withBrowser = async <T>(open: (slot: Slot) => Promise<T>): Promise<T> => {
    if (pages >= budget) {
      replacement ??= renew().finally(() => {
        replacement = undefined;
      });
      await replacement;
    }
    const slot = current;
    slot.opening++;
    try {
      return await open(slot);
    } finally {
      slot.opening--;
      drain(slot);
    }
  };

  const handle = new Proxy({} as Browser, {
    get(_target, property) {
      if (property === LEASE)
        return (): BrowserLeaseStats => ({ generation, pages, totalPages, budget });
      if (property === 'newContext')
        return (...args: Parameters<Browser['newContext']>) =>
          withBrowser(async (slot) => track(slot, await slot.browser.newContext(...args)));
      if (property === 'newPage')
        // Browser.newPage creates its own context, whose `page` event fires before we can listen.
        return (...args: Parameters<Browser['newPage']>) =>
          withBrowser(async (slot) => {
            const page = await slot.browser.newPage(...args);
            track(slot, page.context());
            if (slot === current) pages++;
            totalPages++;
            return page;
          });
      if (property === 'close')
        return async (...args: Parameters<Browser['close']>) => {
          await replacement?.catch(() => undefined);
          await Promise.all([
            current.browser.close(...args),
            ...[...retired].map((slot) => closeRetired(slot, args[0]?.reason ?? 'Test ended.')),
          ]);
        };
      const value = Reflect.get(current.browser, property, current.browser) as unknown;
      return typeof value === 'function'
        ? (value as (...a: unknown[]) => unknown).bind(current.browser)
        : value;
    },
  });
  return handle;
}

/**
 * Worker-scoped `browser` fixture body for `test.extend`, mirroring Playwright 1.59's own launch call: an
 * argument-less `launch()` picks up the config's `headless`, `channel` and `launchOptions` (Playwright's auto
 * `_browserOptions` fixture sets them as defaults; checked with `slowMo` against the stock fixture). Remote
 * browsers (`connectOptions`) are not supported and are refused rather than silently replaced.
 */
export function budgetedBrowserFixture() {
  return [
    async (
      {
        playwright,
        browserName,
        connectOptions,
      }: { playwright: Record<string, BrowserType>; browserName: string; connectOptions?: unknown },
      use: (browser: Browser) => Promise<void>,
    ) => {
      if (connectOptions)
        throw new Error(
          'budgetedBrowserFixture: connectOptions (remote browser) is not supported.',
        );
      const budget = PAGE_BUDGET[browserName] ?? Number.POSITIVE_INFINITY;
      const browser = await leaseBrowser(() => playwright[browserName].launch(), budget);
      try {
        await use(browser);
      } finally {
        await browser.close({ reason: 'Test ended.' });
      }
    },
    { scope: 'worker' as const, timeout: 0 },
  ] as const;
}
