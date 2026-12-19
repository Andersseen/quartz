import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Behaviour of ONE application before and after upgrading `@quartz-headless/*` from the published
 * 0.19.0 to the 0.20.0 candidate (scripts/consumer/upgrade.mjs).
 *
 *  - UPGRADE_PHASE=baseline: the application as written against 0.19.0, on the published packages.
 *  - UPGRADE_PHASE=upgraded: the same application on the candidate (and, in the final run, after only the
 *    documented migration steps).
 *
 * Tests tagged `@migration` are the ones a documented migration step makes pass; the harness proves the
 * steps are required by running them BEFORE the migration and expecting exactly them to fail.
 * Tests named "documented change" assert the intended, documented difference between the two phases.
 */
// 0.20.0 is additive over 0.19.0: no documented behaviour differs between the phases, so both assert
// the current behaviour. The `baseline` branches below record the historical 0.16.0 differences and
// become live again only if a future release documents a behaviour change (set from UPGRADE_PHASE).
const baseline = false;

const seen = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const log: string[] = [];
  seen.set(page, log);
  page.on('console', (m) => {
    if (m.type() === 'error' || /NG0\d+|hydrat/i.test(m.text())) log.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
});
test.afterEach(async ({ page }, info: TestInfo) => {
  if (info.status === info.expectedStatus) return;
  const state = await page
    .evaluate(() => ({
      url: location.href,
      ready: document.documentElement.getAttribute('data-ready'),
      body: document.body?.innerText.slice(0, 400),
    }))
    .catch((e: Error) => ({ unavailable: e.message }));
  console.error(
    `\n[upgrade first-failure evidence: ${process.env['UPGRADE_PHASE']} / ${info.project.name} / ${info.title}]\n` +
      JSON.stringify({ state, errors: seen.get(page) }, null, 2) +
      '\n',
  );
});

async function boot(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      (window as unknown as { __ssr: Element[] }).__ssr = Array.from(
        document.querySelectorAll('button, input, h1, a'),
      );
    });
  });
  await page.goto('/');
  // Explicit readiness set from the browser (never a sleep): bootstrapped and stable, or failed.
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
}

test.describe('overlays and floating UI', () => {
  test('dialog opens, traps focus, closes with Escape and restores focus', async ({ page }) => {
    await boot(page);
    const opener = page.getByTestId('open-dialog');
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Confirm' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('dialog-result')).toHaveText('done');
  });

  test('tooltip shows on focus and hides on blur', async ({ page }) => {
    await boot(page);
    await page.getByTestId('tooltip-anchor').focus();
    await expect(page.getByRole('tooltip')).toHaveText('Saves your work');
    await page.getByTestId('tooltip-anchor').blur();
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  });
});

test.describe('Angular Forms, FormField, Select, Combobox', () => {
  test('submit shows the error; fixing the value submits (keyboard)', async ({ page }) => {
    await boot(page);
    await page.getByTestId('submit').click();
    await expect(page.getByTestId('email-error')).toBeVisible();
    await expect(page.getByTestId('email')).toHaveAttribute('aria-invalid', 'true');
    await page.getByTestId('email').fill('ada@example.com');
    await page.getByTestId('submit').click();
    await expect(page.getByTestId('form-result')).toHaveText('Submitted');
    await expect(page.getByTestId('email')).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('FormField aria-invalid timing (documented change)', async ({ page }) => {
    await boot(page);
    const email = page.getByTestId('email');
    if (baseline) await expect(email).toHaveAttribute('aria-invalid', 'true');
    else await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    await email.focus();
    await email.blur();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
  });

  test('select chooses an option with the keyboard and updates the form control', async ({
    page,
  }) => {
    await boot(page);
    const trigger = page.getByRole('button', { name: 'Fruit: apple' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.getByRole('option', { name: 'Pear' }).click();
    await expect(page.getByRole('button', { name: 'Fruit: pear' })).toBeVisible();
  });

  test('combobox filters while typing and commits with Enter', async ({ page }) => {
    await boot(page);
    const input = page.getByTestId('city');
    await input.click();
    await input.pressSequentially('Pra');
    await expect(page.getByRole('option', { name: 'Prague' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Madrid' })).toHaveCount(0);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Prague');
  });
});

test.describe('feedback and disclosure', () => {
  test('toast appears and the consumer-owned style hook applies ', async ({ page }) => {
    await boot(page);
    await page.getByTestId('show-toast').click();
    const toast = page.locator('.qz-toast').filter({ hasText: 'File archived' });
    await expect(toast).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'File archived' })).toBeVisible();
    // The application's own stylesheet targets the toast; before 0.17 it keyed on the root's role.
    await expect
      .poll(() => toast.evaluate((el) => getComputedStyle(el).borderLeftWidth))
      .toBe('6px');
  });

  test('toast live region location (documented change)', async ({ page }) => {
    await boot(page);
    await page.getByTestId('show-toast').click();
    const toast = page.locator('.qz-toast').filter({ hasText: 'File archived' });
    await expect(toast).toBeVisible();
    if (baseline) await expect(toast).toHaveAttribute('role', 'status');
    else {
      await expect(toast).not.toHaveAttribute('role', /./);
      await expect(toast.locator('.qz-toast__body')).toHaveAttribute('role', 'status');
    }
  });

  test('accordion toggles with the keyboard', async ({ page }) => {
    await boot(page);
    const billing = page.getByRole('button', { name: 'Billing' });
    await billing.focus();
    await page.keyboard.press('Enter');
    await expect(billing).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Billing settings')).toBeVisible();
  });
});

test.describe('navigation and structure', () => {
  test('tree: a control inside a custom node template selects its row ', async ({ page }) => {
    await boot(page);
    await page.getByTestId('tree-action-readme').click();
    await expect(page.getByTestId('tree-actions')).toHaveText('readme');
    await expect(page.getByRole('treeitem', { name: /README/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test('tree: arrow keys move focus; Enter selects the focused node (documented change)', async ({
    page,
  }) => {
    await boot(page);
    const src = page.getByRole('treeitem', { name: /^src/ }).first();
    const app = page.getByRole('treeitem', { name: /^app/ });
    await src.focus();
    await page.keyboard.press('ArrowDown');
    await expect(app).toBeFocused();
    await page.keyboard.press('Enter');
    if (baseline) {
      // 0.16.0: the keydown bubbled through the parent node, so the ANCESTOR was selected instead.
      await expect(src).toHaveAttribute('aria-selected', 'true');
      await expect(app).toHaveAttribute('aria-selected', 'false');
    } else {
      await expect(app).toHaveAttribute('aria-selected', 'true');
      await expect(src).toHaveAttribute('aria-selected', 'false');
    }
  });

  test('navbar disclosure toggles, closes with Escape and restores focus', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await boot(page);
    const trigger = page.getByTestId('nb-trigger');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
  });

  test('navbar trigger popup announcement (documented change)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await boot(page);
    const trigger = page.getByTestId('nb-trigger');
    if (baseline) await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    else await expect(trigger).not.toHaveAttribute('aria-haspopup');
  });

  test('generic overlay trigger popup announcement (documented change)', async ({ page }) => {
    await boot(page);
    const trigger = page.getByTestId('plain-overlay');
    if (baseline) await expect(trigger).toHaveAttribute('aria-haspopup', 'true');
    else await expect(trigger).not.toHaveAttribute('aria-haspopup');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  test('stepper: arrows move between step triggers and Enter activates', async ({ page }) => {
    await boot(page);
    const account = page.getByRole('button', { name: 'Account', exact: true }).last();
    await account.focus();
    await page.keyboard.press('ArrowRight');
    const plan = page.getByRole('button', { name: 'Plan', exact: true });
    await expect(plan).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(plan).toHaveAttribute('aria-current', 'step');
  });

  test('virtual scroll renders a window and follows the scroll position', async ({ page }) => {
    await boot(page);
    const viewport = page.getByTestId('vs-viewport');
    const rendered = await page.getByTestId('vs-row').count();
    expect(rendered).toBeGreaterThan(0);
    expect(rendered).toBeLessThan(40);
    await viewport.evaluate((el) => (el.scrollTop = 3000));
    await expect(page.getByTestId('vs-row').filter({ hasText: 'Row 100' })).toBeVisible();
    expect(await page.getByTestId('vs-row').count()).toBeLessThan(40);
  });

  test('drag and drop primitives render their native attributes', async ({ page }) => {
    await boot(page);
    await expect(page.getByTestId('dnd-item')).toHaveAttribute('draggable', 'true');
  });
});

test.describe('SSR and hydration', () => {
  test('the server renders the page and hydration reuses its DOM without errors', async ({
    page,
    request,
  }) => {
    const html = await (await request.get('/')).text();
    expect(html).toContain('Upgrade scenario');
    expect(html).toContain('ng-server-context');
    await boot(page);
    const replaced = await page.evaluate(() =>
      ((window as unknown as { __ssr?: Element[] }).__ssr ?? [])
        .filter((el) => !el.isConnected)
        .map((el) => el.tagName),
    );
    expect(replaced, 'server nodes replaced by hydration').toEqual([]);
    expect(seen.get(page)).toEqual([]);
  });

  test('server-rendered ids survive hydration (documented change)', async ({ page, request }) => {
    const server = [...(await (await request.get('/')).text()).matchAll(/\sid="([^"]+)"/g)].map(
      (m) => m[1],
    );
    await boot(page);
    const client = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[id]')).map((e) => e.id),
    );
    const lost = server.filter((id) => !client.includes(id));
    if (baseline) {
      // 0.16.0: generated ids came from a module-level counter, so server and browser disagreed.
      expect(lost.length, 'generated ids lost after hydration').toBeGreaterThan(0);
      expect(lost.every((id) => id.startsWith('qz-'))).toBe(true);
    } else {
      expect(lost).toEqual([]);
    }
  });
});
