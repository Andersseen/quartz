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
