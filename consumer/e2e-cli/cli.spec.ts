import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * First-failure evidence (0.28): everything needed to tell "wrong server", "app did not start" and
 * "control missing" apart is printed and attached when a test fails. Nothing is retried or hidden.
 */
const evidence = new WeakMap<Page, { console: string[]; failed: string[] }>();
test.beforeEach(({ page }) => {
  const seen = { console: [] as string[], failed: [] as string[] };
  evidence.set(page, seen);
  page.on('console', (m) => seen.console.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => seen.console.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => seen.failed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on(
    'response',
    (r) => r.status() >= 400 && seen.failed.push(`${r.url()} HTTP ${r.status()}`),
  );
});
test.afterEach(async ({ page }, info: TestInfo) => {
  if (info.status === info.expectedStatus) return;
  const seen = evidence.get(page);
  const snapshot = await page
    .evaluate(() => ({
      url: location.href,
      title: document.title,
      ready: document.documentElement.getAttribute('data-ready'),
      appRoot: document.querySelector('app-root')?.outerHTML.slice(0, 600) ?? null,
      body: document.body?.innerText.slice(0, 600) ?? null,
    }))
    .catch((e: Error) => ({ unavailable: e.message }));
  const report = JSON.stringify(
    { page: snapshot, console: seen?.console, failedRequests: seen?.failed },
    null,
    2,
  );
  console.error(`\n[cli-consumer first-failure evidence: ${info.project.name}]\n${report}\n`);
  await info.attach('first-failure-evidence.json', {
    body: report,
    contentType: 'application/json',
  });
});

/** Behaviour of components whose SOURCE was copied by `quartz add` into a fresh Angular app. */
test('copied accordion toggles, copied splitter resizes, copied dialog opens and closes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  // Explicit readiness, never a sleep: the app marks itself ready (or failed) from the browser.
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');

  const trigger = page.getByRole('button', { name: 'Details' });
  // Non-collapsible by default: the first item starts open and cannot be closed (APG).
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Panel A')).toBeVisible();

  const handle = page.getByTestId('handle');
  const before = Number(await handle.getAttribute('aria-valuenow'));
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(async () => Number(await handle.getAttribute('aria-valuenow')))
    .toBeGreaterThan(before);

  await page.getByTestId('open').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dialog-body')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialog-body')).toHaveCount(0);
  await expect(page.getByTestId('open')).toBeFocused();

  expect(errors).toEqual([]);
});

/**
 * 0.40: copied `popover` and `menu` sources (`quartz add popover menu`) with delays and activation
 * modes. The page clock is frozen so each delay is exact; every window leaves a margin of tens of
 * milliseconds, so the 1 ms flush Zoneless change detection needs never decides a boundary.
 */
test('copied popover and menu: delayed open, hover + focus menu, nested submenu, dialog', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const now = await page.evaluate(() => Date.now());
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1_000);
  const advance = async (ms: number) => {
    await page.clock.runFor(ms);
    await page.clock.runFor(1);
  };

  // Delayed popover + programmatic (controlled) open.
  await page.getByTestId('popover-trigger').click();
  await advance(100);
  await expect(page.getByTestId('popover-body')).toHaveCount(0);
  await advance(80);
  await expect(page.getByTestId('popover-body')).toBeVisible();
  await expect(page.getByTestId('popover-state')).toHaveText('open');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('popover-body')).toHaveCount(0);

  // Click menu keeps the default behaviour.
  await page.getByTestId('click-trigger').click();
  await expect(page.getByTestId('click-panel')).toBeVisible();
  await page.getByRole('menuitem', { name: 'Click item' }).click();
  await advance(0);
  await expect(page.getByTestId('choice')).toHaveText('click');

  // Hover + focus menu: no focus theft, submenu, keyboard.
  const unrelated = page.getByTestId('unrelated');
  await unrelated.focus();
  await page.getByTestId('hover-trigger').hover();
  await advance(60);
  await expect(page.getByTestId('hover-panel')).toHaveCount(0);
  await advance(80);
  await expect(page.getByTestId('hover-panel')).toBeVisible();
  await expect(unrelated).toBeFocused();
  await page.getByRole('menuitem', { name: 'More' }).hover({ steps: 6 });
  await advance(120);
  await expect(page.getByTestId('sub-panel')).toBeVisible();
  await page.getByRole('menuitem', { name: 'Deep item' }).hover({ steps: 6 });
  await advance(1_000);
  await expect(page.getByTestId('hover-panel')).toBeVisible();
  await unrelated.hover();
  await advance(300);
  await expect(page.getByTestId('hover-panel')).toHaveCount(0);

  await page.getByTestId('hover-trigger').focus();
  await advance(150);
  await expect(page.getByTestId('hover-panel')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Hover item' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('hover-panel')).toHaveCount(0);
  await advance(1_000);
  await expect(page.getByTestId('hover-panel')).toHaveCount(0);

  // Inside a dialog.
  await page.getByTestId('dialog-open').click();
  await expect(page.getByTestId('dialog-interactions')).toBeVisible();
  await page.getByTestId('dialog-menu').hover();
  await advance(100);
  await page.getByRole('menuitem', { name: 'Dialog item' }).click();
  await advance(0);
  await expect(page.getByTestId('choice')).toHaveText('dialog');
  await expect(page.getByTestId('dialog-interactions')).toBeVisible();

  expect(errors).toEqual([]);
});
