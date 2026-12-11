import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export interface PageHealth {
  errors: string[];
}

export interface BootOptions {
  /** Expected final pathname (string = exact). Defaults to the requested path: a redirect fails. */
  path?: string | RegExp;
  /** Accessible name of the expected level-1 heading. Defaults to "any visible h1". */
  heading?: string | RegExp;
  /** Upper bound for each readiness condition; defaults to the expect timeout (only narrowed by tests). */
  timeout?: number;
}

/** What the page currently proves. `hydrated` is the client-takeover condition `boot()` waits for. */
export interface ReadinessState {
  /** Document produced by this consumer's SSR server (`<app-root ng-server-context="ssr">`, own title). */
  consumerSsr: boolean;
  /** `app-root[ng-version]`: present in the RAW server HTML too, so never sufficient on its own. */
  ngVersion: boolean;
  /** Component hosts still carrying server hydration annotations (`ngh`); the client removes each one. */
  pendingHosts: number;
  /** Elements still carrying event-replay `jsaction` markers; the client removes them once it owns them. */
  pendingReplay: number;
  hydrated: boolean;
}

/** Navigation stages per page, read by the failure diagnostics (`fixture.ts`): where did it stop? */
const stages = new WeakMap<Page, string[]>();
export const navigationStages = (page: Page): string[] => stages.get(page) ?? [];
const stage = (page: Page, name: string) => {
  const list = stages.get(page) ?? [];
  if (list.length < 40) list.push(`${new Date().toISOString().slice(11, 23)} ${name}`);
  stages.set(page, list);
};

export function readinessState(page: Page): Promise<ReadinessState> {
  return page.evaluate(() => {
    const root = document.querySelector('app-root');
    const consumerSsr =
      document.title === 'Quartz consumer' && root?.getAttribute('ng-server-context') === 'ssr';
    const ngVersion = root?.hasAttribute('ng-version') ?? false;
    const pendingHosts = document.querySelectorAll('[ngh]').length;
    const pendingReplay = document.querySelectorAll('[jsaction]').length;
    return {
      consumerSsr,
      ngVersion,
      pendingHosts,
      pendingReplay,
      hydrated: consumerSsr && ngVersion && pendingHosts === 0 && pendingReplay === 0,
    };
  });
}

/**
 * Opens a route of the installed-package consumer and resolves only when the CLIENT owns it (0.34).
 *
 * The previous contract (`app-root[ng-version]` + `networkidle`) proved nothing: `ng-version` is in the raw
 * server HTML, and a quiet network is neither necessary nor sufficient for hydration (a long-lived
 * background request blocks it forever; a hydration failure reaches it anyway). Ready now means:
 *
 *  1. the navigation answered 200 and ended on the requested path (redirects must be declared);
 *  2. the document is this consumer's SSR output, not another application or a client-only shell;
 *  3. hydration claimed the server DOM: no `ngh` host annotation and no `jsaction` event-replay marker is
 *     left (both are present in raw SSR and with scripts blocked; Angular removes them on takeover);
 *  4. the route rendered its heading.
 *
 * Every server-rendered interactive node is recorded at `readyState === 'interactive'` (before deferred
 * module scripts run) so a test can later prove hydration REUSED the server DOM instead of replacing it.
 * Nothing sleeps, retries or widens a timeout; every wait is a web-first condition.
 */
export async function boot(
  page: Page,
  path: string,
  options: BootOptions = {},
): Promise<PageHealth> {
  const health: PageHealth = { errors: [] };
  const timeout = options.timeout;
  page.on('console', (m) => {
    if (m.type() === 'error' || /NG0\d+|hydrat/i.test(m.text()))
      health.errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => health.errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => r.isNavigationRequest() && stage(page, `request ${r.method()}`));
  page.on(
    'response',
    (r) => r.request().isNavigationRequest() && stage(page, `response ${r.status()}`),
  );
  page.on('domcontentloaded', () => stage(page, 'domcontentloaded'));
  page.on('load', () => stage(page, 'load'));
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      (window as unknown as { __ssrNodes: Element[] }).__ssrNodes = Array.from(
        document.querySelectorAll('button, input, textarea, a, h1, label'),
      );
    });
  });
  stage(page, `goto ${path}`);
  // `domcontentloaded`: the conditions below are the contract, not the load event.
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  if (!response) throw new Error(`consumer readiness: no HTTP response for ${path}`);
  expect(response.status(), `consumer readiness: HTTP status for ${path}`).toBe(200);
  const expected = options.path ?? new URL(path, 'http://consumer.invalid').pathname;
  await expect
    .poll(() => new URL(page.url()).pathname, {
      message: `consumer readiness: unexpected final path for ${path}`,
      timeout,
    })
    .toMatch(typeof expected === 'string' ? new RegExp(`^${escapeRegExp(expected)}$`) : expected);
  stage(page, 'url');
  await expect
    .poll(() => readinessState(page), {
      message: `consumer readiness: ${path} was not hydrated by the client (consumer SSR document, ng-version, no [ngh] hosts and no [jsaction] markers left)`,
      timeout,
    })
    .toMatchObject({ hydrated: true });
  stage(page, 'hydrated');
  const heading =
    options.heading === undefined
      ? page.locator('h1').first()
      : page.getByRole('heading', { level: 1, name: options.heading }).first();
  await expect(heading, `consumer readiness: ${path} rendered no heading`).toBeVisible({ timeout });
  stage(page, 'ready');
  return health;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Server-rendered interactive nodes that hydration disconnected (replaced) — must be empty. */
export function replacedNodes(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    ((window as unknown as { __ssrNodes?: Element[] }).__ssrNodes ?? [])
      .filter((n) => !n.isConnected)
      .map(
        (n) =>
          `${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''}:${(n.textContent ?? '').trim().slice(0, 20)}`,
      ),
  );
}

/** Duplicate ids and dangling ARIA references in the CURRENT DOM. */
export function domIntegrity(page: Page): Promise<{ duplicates: string[]; dangling: string[] }> {
  return page.evaluate(() => {
    const ids = new Map<string, number>();
    document.querySelectorAll('[id]').forEach((e) => ids.set(e.id, (ids.get(e.id) ?? 0) + 1));
    const duplicates = [...ids].filter(([, n]) => n > 1).map(([id]) => id);
    const dangling: string[] = [];
    const attrs = ['aria-labelledby', 'aria-describedby', 'aria-activedescendant', 'aria-controls'];
    document.querySelectorAll(attrs.map((a) => `[${a}]`).join(',')).forEach((el) => {
      for (const attr of attrs) {
        const value = el.getAttribute(attr);
        if (!value) continue;
        // aria-controls may legitimately point at a not-yet-rendered popup while collapsed.
        if (attr === 'aria-controls' && el.getAttribute('aria-expanded') !== 'true') continue;
        for (const id of value.split(/\s+/)) {
          if (id && !document.getElementById(id))
            dangling.push(`${el.tagName.toLowerCase()}[${attr}]→${id}`);
        }
      }
    });
    return { duplicates, dangling };
  });
}

export async function expectHealthy(page: Page, health: PageHealth): Promise<void> {
  expect(health.errors, 'console/page errors').toEqual([]);
  const { duplicates, dangling } = await domIntegrity(page);
  expect(duplicates, 'duplicate ids').toEqual([]);
  expect(dangling, 'dangling ARIA references').toEqual([]);
}

export async function axe(page: Page, scope?: string): Promise<void> {
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (scope) builder = builder.include(scope);
  const results = await builder.analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
  ).toEqual([]);
}
