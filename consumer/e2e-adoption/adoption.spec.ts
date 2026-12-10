import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

/**
 * First-use flows on the examples the website shows (examples/manifest.json), installed from the
 * real artifacts by scripts/consumer/adoption.mjs (0.33).
 *
 * ADOPTION_ARTIFACT=published runs against the npm registry packages; =candidate against the
 * candidate tarballs. Where the two versions legitimately differ (the documented behaviour changes
 * in docs/api/version-context.json) the assertion states the version it expects, so the suite is
 * evidence for the "Differs in the published version" labels and not just a smoke test.
 */
const artifact = process.env['ADOPTION_ARTIFACT'] ?? 'candidate';
const published = artifact === 'published';
const included = new Set((process.env['ADOPTION_EXAMPLES'] ?? '').split(',').filter(Boolean));

const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const log: string[] = [];
  errors.set(page, log);
  page.on('console', (m) => {
    if (m.type() === 'error' || /NG0\d+/.test(m.text())) log.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
});
test.afterEach(async ({ page }, info: TestInfo) => {
  if (info.status !== info.expectedStatus)
    console.error(
      `\n[adoption first-failure evidence: ${artifact} / ${info.project.name} / ${info.title}]\n` +
        JSON.stringify({ url: page.url(), errors: errors.get(page) }, null, 2),
    );
});

/** Navigate to an example and wait for the explicit readiness marker set by the browser. */
async function open(page: Page, id: string): Promise<void> {
  test.skip(!included.has(id), `${id} is not part of this ${artifact} build`);
  await page.goto(`/${id}`);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
}

/**
 * Activate an opener from the keyboard. WebKit does not focus a button on mouse click, so a
 * click-opened layer has nothing to return focus to there; keyboard activation makes the
 * focus-return assertions meaningful in all three engines (the repository's e2e convention).
 */
async function activate(target: Locator): Promise<void> {
  await target.focus();
  await target.press('Enter');
}

function expectNoErrors(page: Page): void {
  expect(errors.get(page), 'console and page errors').toEqual([]);
}

test.describe('Core only', () => {
  test('filters popover: open, dismiss with Escape, trigger state', async ({ page }) => {
    await open(page, 'filters-popover');
    const trigger = page.getByRole('button', { name: 'Filters' });
    await trigger.click();
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Panel open')).toBeVisible();
    // Documented difference (overlay-trigger-haspopup): 0.16.0 forces "true"; the candidate keeps
    // the value the application set.
    await expect(trigger).toHaveAttribute('aria-haspopup', published ? 'true' : 'dialog');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Filters' })).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expectNoErrors(page);
  });

  test('QzIdGenerator ids survive hydration (candidate only)', async ({ page, request }) => {
    test.skip(published, 'QzIdGenerator does not exist in the published version');
    const html = await (await request.get('/field-ids')).text();
    const serverId = /<input[^>]*\sid="([^"]+)"/.exec(html)?.[1];
    expect(serverId).toMatch(/^app-display-name-\d+$/);
    await open(page, 'field-ids');
    await expect(page.getByLabel('Display name')).toHaveAttribute('id', serverId!);
    await expect(page.getByLabel('Display name')).toHaveAccessibleDescription(
      'Shown on your public profile.',
    );
    expectNoErrors(page);
  });
});

test.describe('Quick Start', () => {
  test('select: open, keyboard, select, focus return, consumer styling', async ({ page }) => {
    await open(page, 'country-select');
    const trigger = page.getByRole('button', { name: 'Choose a country' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    // Both versions move focus into the list on the next animation frame; keys pressed before that
    // still reach the trigger, where Enter only reopens. Wait for focus to be inside the list.
    await expect(listbox.locator('[role="option"]:focus')).toHaveCount(1);
    await page.keyboard.press('ArrowDown');
    const highlighted = page.locator('[role="option"][data-qz-highlighted]');
    await expect(highlighted).toHaveCount(1);
    await expect(highlighted).toBeFocused();
    // Consumer-owned styling: the example's own CSS colours the highlighted option.
    await expect(highlighted).toHaveCSS('background-color', 'rgb(238, 238, 255)');
    const label = (await highlighted.textContent())!.trim();
    await page.keyboard.press('Enter');
    await expect(listbox).toHaveCount(0);
    await expect(page.getByRole('button', { name: label })).toBeFocused();
    const value = { Spain: 'es', France: 'fr', Italy: 'it' }[label];
    await expect(page.getByText(`Selected value: ${value}`)).toBeVisible();

    // Pointer selection and Escape: Escape closes without changing the value.
    await page.getByRole('button', { name: label }).click();
    await page.getByRole('option', { name: 'Italy' }).click();
    await expect(page.getByText('Selected value: it')).toBeVisible();
    await page.getByRole('button', { name: 'Italy' }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Italy' })).toBeFocused();
    await expect(page.getByText('Selected value: it')).toBeVisible();
    await expect(page.getByRole('option', { name: 'Italy' })).toHaveCount(0);
    expectNoErrors(page);
  });
});

test.describe('Angular Forms (optional entry point)', () => {
  test('initial, user, programmatic, disabled, reset and required', async ({ page }) => {
    await open(page, 'subscription-form');
    const state = page.getByTestId('form-state');
    await expect(state).toContainText('"plan": "free"');
    await expect(state).toContainText('"newsletter": true');
    await expect(state).toContainText('valid');

    // User-driven updates.
    await page.getByRole('button', { name: /^Plan Free$/ }).click();
    await page.getByRole('option', { name: 'Enterprise' }).click();
    await expect(state).toContainText('"plan": "enterprise"');
    const newsletter = page.getByRole('switch', { name: 'Product newsletter' });
    await expect(newsletter).toHaveAttribute('aria-checked', 'true');
    await newsletter.click();
    await expect(newsletter).toHaveAttribute('aria-checked', 'false');
    await expect(state).toContainText('"newsletter": false');

    // Programmatic change: the control renders it, silently.
    await page.getByRole('button', { name: 'Set plan to Team' }).click();
    await expect(page.getByRole('button', { name: /^Plan Team$/ })).toBeVisible();
    await expect(state).toContainText('"plan": "team"');

    // Disabled state blocks interaction.
    await page.getByRole('button', { name: 'Disable plan' }).click();
    await expect(state).toContainText('disabled');
    const planTrigger = page.getByRole('button', { name: /^Plan Team$/ });
    await expect(planTrigger).toBeDisabled();
    await page.getByRole('button', { name: 'Enable plan' }).click();
    await expect(planTrigger).toBeEnabled();

    // Reset and required validation.
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(state).toContainText('"plan": null');
    await expect(state).toContainText('"newsletter": true');
    await expect(state).toContainText('invalid');
    await expect(page.getByRole('button', { name: /^Plan Choose a plan$/ })).toBeVisible();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByTestId('saved')).toHaveText('Choose a plan');
    expectNoErrors(page);
  });
});

test.describe('Complete examples', () => {
  test('dialog: focus moves in, Escape closes, focus returns, result', async ({ page }) => {
    await open(page, 'confirm-dialog');
    const opener = page.getByRole('button', { name: 'Archive project' });
    await activate(opener);
    const dialog = page.getByRole('dialog', { name: 'Archive this project?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await activate(opener);
    await page.getByRole('button', { name: 'Archive', exact: true }).click();
    await expect(page.getByText('Result: archived')).toBeVisible();
    await expect(opener).toBeFocused();
    expectNoErrors(page);
  });

  test('combobox: filter, keyboard commit', async ({ page }) => {
    await open(page, 'fruit-combobox');
    const input = page.getByRole('combobox', { name: 'Fruit' });
    await input.fill('Ban');
    await expect(page.getByRole('option')).toHaveText(['Banana']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Selected: Banana')).toBeVisible();
    await expect(input).toHaveValue('Banana');
    await expect(input).toBeFocused();
    expectNoErrors(page);
  });

  test('combobox status announcement (candidate only)', async ({ page }) => {
    test.skip(published, 'qzComboboxStatus does not exist in the published version');
    await open(page, 'city-combobox-status');
    const status = page.getByRole('status');
    await expect(status).toHaveAttribute('aria-live', 'polite');
    await page.getByRole('combobox', { name: 'City' }).fill('Pr');
    await expect(status).toHaveText('1 city available');
    await page.getByRole('combobox', { name: 'City' }).fill('zz');
    await expect(status).toHaveText('No cities found');
    expectNoErrors(page);
  });

  test('form field: relationships and invalid-state timing', async ({ page }) => {
    await open(page, 'email-field');
    const input = page.getByRole('textbox', { name: 'Email' });
    await expect(input).toHaveAccessibleDescription('We never share it.');
    // Documented difference (form-field-aria-invalid): 0.16.0 announces a pristine required field as
    // invalid; the candidate waits for touched/dirty.
    if (published) await expect(input).toHaveAttribute('aria-invalid', 'true');
    else await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Enter a valid email address.')).toHaveCount(0);
    await input.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription(
      'We never share it. Enter a valid email address.',
    );
    await input.fill('ada@example.com');
    await expect(page.getByText('Enter a valid email address.')).toHaveCount(0);
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expectNoErrors(page);
  });

  test('toast: announced without moving focus; DOM and focus return per version', async ({
    page,
  }) => {
    await open(page, 'save-toast');
    const save = page.getByRole('button', { name: 'Save draft' });
    await activate(save);
    const toast = page.locator('.qz-toast');
    await expect(toast).toHaveCount(1);
    await expect(toast).toContainText('Draft saved');
    await expect(save).toBeFocused();
    // Documented difference (toast-live-region).
    if (published) {
      await expect(toast).toHaveAttribute('role', 'status');
    } else {
      await expect(toast).not.toHaveAttribute('role', /.+/);
      await expect(toast.locator('.qz-toast__body')).toHaveAttribute('role', 'status');
    }
    const close = toast.getByRole('button', { name: 'Close notification' });
    await close.focus();
    await page.keyboard.press('Enter');
    await expect(toast).toHaveCount(0);
    // Documented difference (toast-focus-return): 0.16.0 leaves focus on <body>.
    if (published) await expect(page.locator('body')).toBeFocused();
    else await expect(save).toBeFocused();
    expectNoErrors(page);
  });
});

test.describe('Recipe A: CRUD form in a dialog', () => {
  test('validation, select, switch, pending state, toast and focus return', async ({ page }) => {
    await open(page, 'team-members');
    const add = page.getByRole('button', { name: 'Add member' });
    await activate(add);
    const dialog = page.getByRole('dialog', { name: 'Add member' });
    await expect(dialog).toBeVisible();

    // Required validation on submit, nothing saved.
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByText('Enter a name.')).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription(
      /Enter a name\./,
    );

    await dialog.getByRole('textbox', { name: 'Name' }).fill('Linus');
    await expect(dialog.getByText('Enter a name.')).toHaveCount(0);
    await dialog.getByRole('button', { name: /^Role Viewer$/ }).click();
    await page.getByRole('option', { name: 'Editor' }).click();
    await expect(dialog.getByRole('button', { name: /^Role Editor$/ })).toBeVisible();
    await dialog.getByRole('switch', { name: 'Active' }).click();
    await expect(dialog.getByRole('switch', { name: 'Active' })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    // Record the pending state as it happens (no timing assumptions).
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __pending: string[] }).__pending = seen;
      const submit = document.querySelector<HTMLButtonElement>('.crud-actions [type=submit]')!;
      new MutationObserver(() =>
        seen.push(`${submit.textContent?.trim()}|${submit.disabled}`),
      ).observe(submit, { attributes: true, childList: true, subtree: true, characterData: true });
    });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    const pending = await page.evaluate(
      () => (window as unknown as { __pending: string[] }).__pending,
    );
    expect(pending).toContain('Saving…|true');
    await expect(page.getByText('Linus saved')).toBeVisible();
    await expect(page.getByText('Linus — Editor — inactive')).toBeVisible();
    await expect(add).toBeFocused();

    // Edit and cancel: values prefilled, focus returns to the row's button.
    const edit = page.getByRole('button', { name: 'Edit Ada' });
    await activate(edit);
    const editDialog = page.getByRole('dialog', { name: 'Edit member' });
    await expect(editDialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Ada');
    await editDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(editDialog).toHaveCount(0);
    await expect(edit).toBeFocused();
    expectNoErrors(page);
  });
});

test.describe('Recipe B: application shell', () => {
  test('desktop: navigation flyout and account popover with focus return', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, 'app-shell');
    await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
    const products = page.getByRole('button', { name: 'Products' });
    await products.click();
    await expect(page.getByRole('link', { name: 'Analytics' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('link', { name: 'Analytics' })).toBeHidden();
    await expect(products).toBeFocused();

    const account = page.getByRole('button', { name: 'Account' });
    await account.click();
    await expect(page.getByText('Signed in as Ada')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Signed in as Ada')).toHaveCount(0);
    await expect(account).toBeFocused();
    expectNoErrors(page);
  });

  test('mobile: disclosure menu, focus in and back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, 'app-shell');
    await expect(page.getByRole('button', { name: 'Products' })).toBeHidden();
    const menu = page.getByRole('button', { name: 'Menu' });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    // Documented difference (navbar-disclosure).
    if (published) await expect(menu).toHaveAttribute('aria-haspopup', 'menu');
    else await expect(menu).not.toHaveAttribute('aria-haspopup', /.+/);
    await activate(menu);
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('link', { name: 'Billing' })).toBeVisible();
    await expect(page.locator('.shell-menu :focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('link', { name: 'Billing' })).toBeHidden();
    await expect(menu).toBeFocused();
    expectNoErrors(page);
  });
});

test.describe('Recipe C: SSR and hydration', () => {
  test('server-rendered, hydrated, interactive; overlay removed with the route', async ({
    page,
    request,
  }) => {
    test.skip(
      !included.has('inventory-panel'),
      `inventory-panel is not part of this ${artifact} build`,
    );
    const html = await (await request.get('/inventory-panel')).text();
    expect(html).toContain('Anchor bolt');
    expect(html).toContain('ngh');
    const serverTabIds = [
      ...html.matchAll(/role="tab"[^>]*\sid="([^"]+)"|\sid="([^"]+)"[^>]*role="tab"/g),
    ]
      .map((m) => m[1] ?? m[2])
      .filter(Boolean);

    await page.addInitScript(() => {
      document.addEventListener('readystatechange', () => {
        if (document.readyState !== 'interactive') return;
        (window as unknown as { __ssr: Element[] }).__ssr = Array.from(
          document.querySelectorAll('[role="tab"], h2'),
        );
      });
    });
    await open(page, 'inventory-panel');
    // Hydration reused the server DOM: none of the nodes captured before boot was replaced.
    const replaced = await page.evaluate(
      () =>
        (window as unknown as { __ssr?: Element[] }).__ssr?.filter((n) => !n.isConnected).length ??
        -1,
    );
    expect(replaced).toBe(0);
    if (!published) {
      // Documented difference (ssr-ids): only the candidate keeps generated server ids.
      const clientTabIds = await page.getByRole('tab').evaluateAll((tabs) => tabs.map((t) => t.id));
      expect(clientTabIds).toEqual(serverTabIds);
    }

    await page.getByRole('tab', { name: /Out of stock/ }).click();
    await expect(page.getByRole('tabpanel')).toContainText('Bracket');

    await page.getByRole('button', { name: 'How restocking works' }).click();
    await expect(page.locator('[data-qz-popover]')).toBeVisible();
    // Route destruction: navigating away removes the overlay with the component.
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { name: 'Adoption examples' })).toBeVisible();
    await expect(page.locator('[data-qz-popover]')).toHaveCount(0);
    expectNoErrors(page);
  });
});

test.describe('Playground Component examples', () => {
  test('every compiled playground example renders', async ({ page }) => {
    test.skip(!process.env['ADOPTION_PLAYGROUNDS'], 'no playground examples in this build');
    await page.goto('/playgrounds');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    const sections = page.locator('section[data-family]');
    expect(await sections.count()).toBeGreaterThan(0);
    for (const section of await sections.all())
      expect(
        await section.locator('*').count(),
        `${await section.getAttribute('data-family')} rendered nothing`,
      ).toBeGreaterThan(1);
    expectNoErrors(page);
  });
});
