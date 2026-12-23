import { expect, test } from './fixture';
import type { Page } from '@playwright/test';
import { axe, boot, expectHealthy } from './helpers';

// WebKit does not focus buttons on mouse click; activate from the keyboard so focus-restoration
// assertions are meaningful in all three engines.
async function activate(page: import('@playwright/test').Page, testId: string) {
  await page.getByTestId(testId).focus();
  await page.keyboard.press('Enter');
}

test.describe('overlays (hydrated)', () => {
  test('dialog containing a select: choose a value, close, focus returns to the opener', async ({
    page,
  }) => {
    const health = await boot(page, '/overlays');
    await activate(page, 'open-dialog');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName('Pick a fruit');
    await axe(page, '[role="dialog"]'); // modal open

    await page.getByRole('button', { name: /^Dialog fruit/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(dialog.getByTestId('dialog-portal').getByRole('listbox')).toBeVisible();
    // Escape ownership: the innermost surface (select) closes first, the dialog stays.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(dialog).toBeVisible();

    await page.getByRole('button', { name: /^Dialog fruit/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(page.getByRole('option').first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('dialog-choice')).toHaveText('pear');
    await expect(page.getByTestId('open-dialog')).toBeFocused();
    await expectHealthy(page, health);
  });

  test('dialog traps focus and Escape closes it', async ({ page }) => {
    await boot(page, '/overlays');
    await activate(page, 'open-dialog');
    await expect(page.getByRole('dialog')).toBeVisible();
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(
      true,
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('open-dialog')).toBeFocused();
  });

  test('a wizard whose steps are a root @if keeps every step inside the dialog', async ({
    page,
  }) => {
    const health = await boot(page, '/overlays');
    await activate(page, 'open-wizard');
    const dialog = page.getByRole('dialog', { name: 'Create account' });
    await dialog.getByRole('button', { name: 'Next step' }).click();
    // A real click: the step must be painted above the backdrop and hit-testable.
    await expect(dialog.getByTestId('wizard-step-two')).toBeVisible();
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('wizard-result')).toHaveText('created');
    await expect(page.getByTestId('wizard-step-two')).toHaveCount(0);
    await expectHealthy(page, health);
  });

  test('a popover whose root branch changes stays anchored and interactive', async ({ page }) => {
    const health = await boot(page, '/overlays');
    await activate(page, 'steps-trigger');
    await page.getByRole('button', { name: 'Show details' }).click();
    const details = page.locator('[data-qz-overlay-container]').getByTestId('steps-details');
    await expect(details).toBeVisible();
    const trigger = page.getByTestId('steps-trigger');
    await expect(trigger).toHaveAttribute('aria-controls', (await details.getAttribute('id'))!);
    const [panel, anchor] = [await details.boundingBox(), await trigger.boundingBox()];
    expect(Math.abs(panel!.y - (anchor!.y + anchor!.height))).toBeLessThan(20);
    await details.getByRole('button', { name: 'Hide details' }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-qz-popover]')).toHaveCount(0);
    // The panel leaves synchronously; the trigger's bindings follow on the next render.
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expectHealthy(page, health);
  });

  test('drawer opens, is a named dialog, closes with Escape and restores focus', async ({
    page,
  }) => {
    await boot(page, '/overlays');
    await activate(page, 'open-drawer');
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await axe(page, '[role="dialog"]');
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(page.getByTestId('open-drawer')).toBeFocused();
  });

  test('tooltip shows on focus with aria-describedby and hides on Escape', async ({ page }) => {
    await boot(page, '/overlays');
    await page.getByTestId('tooltip-anchor').focus();
    const tip = page.getByRole('tooltip');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('Saves your work');
    const describedBy = await page.getByTestId('tooltip-anchor').getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(await tip.getAttribute('id')).toBe(describedBy);
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
  });

  test('popover opens, reports expanded state and closes with Escape', async ({ page }) => {
    await boot(page, '/overlays');
    const trigger = page.getByTestId('popover-trigger');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('popover')).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await axe(page, '[data-testid="popover"]');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('popover')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('menu opens from the keyboard, navigates and selects', async ({ page }) => {
    await boot(page, '/overlays');
    await page.getByTestId('menu-trigger').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await axe(page, '[role="menu"]'); // menu expanded
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(page.getByTestId('menu-choice')).not.toHaveText('none');
    await expect(page.getByTestId('menu-trigger')).toBeFocused();
  });

  test('toast with an action: announced as status, action runs, cleaned up on dismiss', async ({
    page,
  }) => {
    await boot(page, '/overlays');
    // Record what the toast live region contains when it is first attached, then every change.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __toastRegion: string[] }).__toastRegion = seen;
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes)
            if (node instanceof HTMLElement) {
              const region = node.matches('.qz-toast__body')
                ? node
                : node.querySelector('.qz-toast__body');
              if (region) seen.push(`attached:${region.textContent?.trim() ?? ''}`);
            }
      }).observe(document.body, { childList: true, subtree: true });
    });
    const trigger = page.getByTestId('toast');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const toast = page.getByText('File archived');
    await expect(toast).toBeVisible();
    // Focus is not moved by the toast.
    await expect(trigger).toBeFocused();
    // One polite, atomic region per toast; it was attached empty and filled afterwards; the
    // action and close buttons are outside it, so their labels are not part of the announcement.
    const region = page.locator('qz-toast-container [role="status"]');
    await expect(region).toHaveCount(1);
    await expect(region).toHaveAttribute('aria-atomic', 'true');
    await expect(region).toHaveText('File archived');
    await expect(page.locator('qz-toast-container [role="alert"]')).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as { __toastRegion: string[] }).__toastRegion),
    ).toEqual(['attached:']);
    await expect(region.getByRole('button')).toHaveCount(0);
    await axe(page, 'qz-toast-container');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId('toast-undo')).toHaveText('yes');
  });

  test('destroy and recreate: navigating away removes overlay residue', async ({ page }) => {
    await boot(page, '/overlays');
    await activate(page, 'open-drawer');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Forms', exact: true }).click();
    await page.getByRole('link', { name: 'Overlays' }).click();
    await activate(page, 'open-drawer');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.keyboard.press('Escape');
    const residue = await page.evaluate(() => ({
      backdrops: document.querySelectorAll('[data-qz-dialog-backdrop]').length,
      wrappers: document.querySelectorAll('[data-qz-dialog-wrapper]').length,
      overflow: document.body.style.overflow,
    }));
    expect(residue).toEqual({ backdrops: 0, wrappers: 0, overflow: '' });
  });
});

test.describe('toast focus return (hydrated)', () => {
  // WebKit follows macOS Full Keyboard Access: buttons are in the sequential order with Alt+Tab.
  const tab = (browserName: string) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

  test.beforeEach(async ({ page }) => {
    await boot(page, '/overlays');
  });

  const undo = (page: Page, n: number) => page.getByRole('button', { name: `Undo draft ${n}` });
  const close = (page: Page, n: number) => page.getByRole('button', { name: `Close draft ${n}` });

  async function showAndTabToClose(page: Page, browserName: string) {
    const opener = page.getByTestId('toast-focus');
    await activate(page, 'toast-focus');
    await expect(close(page, 1)).toBeVisible();
    await expect(opener).toBeFocused();
    await page.keyboard.press(tab(browserName));
    await expect(undo(page, 1)).toBeFocused();
    await page.keyboard.press(tab(browserName));
    await expect(close(page, 1)).toBeFocused();
    return opener;
  }

  test('keyboard close returns focus to the opener', async ({ page, browserName }) => {
    const opener = await showAndTabToClose(page, browserName);
    await page.keyboard.press('Enter');
    await expect(close(page, 1)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('action dismissal returns focus to the opener', async ({ page, browserName }) => {
    await activate(page, 'toast-focus');
    await expect(undo(page, 1)).toBeVisible();
    await page.keyboard.press(tab(browserName));
    await expect(undo(page, 1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(undo(page, 1)).toHaveCount(0);
    await expect(page.getByTestId('toast-focus')).toBeFocused();
  });

  test('stack eviction and dismissAll never strand focus', async ({ page, browserName }) => {
    const opener = await showAndTabToClose(page, browserName);
    await page.keyboard.press('F2'); // second toast
    await expect(close(page, 2)).toBeVisible();
    await expect(close(page, 1)).toBeFocused();
    await page.keyboard.press('F2'); // third toast evicts the focused first one
    await expect(close(page, 1)).toHaveCount(0);
    await expect(opener).toBeFocused();

    await page.keyboard.press(tab(browserName));
    expect(await page.evaluate(() => !!document.activeElement?.closest('qz-toast'))).toBe(true);
    await page.keyboard.press('F4');
    await expect(page.locator('qz-toast')).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('an opener removed meanwhile is left alone', async ({ page, browserName }) => {
    const opener = await showAndTabToClose(page, browserName);
    await page.keyboard.press('F8');
    await expect(opener).toHaveCount(0);
    await expect(close(page, 1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(close(page, 1)).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });

  test('timed and programmatic dismissal from outside do not steal focus', async ({ page }) => {
    const elsewhere = page.getByTestId('open-dialog');
    await activate(page, 'toast-focus');
    await elsewhere.focus();
    await page.keyboard.press('F3');
    await expect(page.getByText('Expiring')).toBeVisible();
    await expect(page.getByText('Expiring')).toHaveCount(0);
    await expect(elsewhere).toBeFocused();
    await page.keyboard.press('F4');
    await expect(page.locator('qz-toast')).toHaveCount(0);
    await expect(elsewhere).toBeFocused();
  });

  test('route destruction leaves no focus state behind', async ({ page, browserName }) => {
    const health: string[] = [];
    page.on('pageerror', (error) => health.push(error.message));
    await showAndTabToClose(page, browserName);
    await page.keyboard.press('F9'); // navigate away while focus is inside the toast
    await expect(page.locator('qz-toast')).toHaveCount(0);
    await page.getByRole('link', { name: 'Overlays' }).click();
    await expect(close(page, 1)).toBeVisible();
    const elsewhere = page.getByTestId('open-dialog');
    await elsewhere.focus();
    await page.keyboard.press('F4');
    await expect(page.locator('qz-toast')).toHaveCount(0);
    await expect(elsewhere).toBeFocused();
    expect(health).toEqual([]);
  });
});

test('a transformed scrolling portal inherits theme and keeps viewport offsets', async ({
  page,
}) => {
  const health = await boot(page, '/overlays');
  const workspace = page.getByTestId('portal-workspace');
  const trigger = workspace.getByTestId('workspace-trigger');
  const panel = workspace.getByTestId('workspace-popover');
  await trigger.click();
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('color', 'rgb(20, 40, 60)');

  const offsets = async () => {
    const [anchor, surface] = await Promise.all([trigger.boundingBox(), panel.boundingBox()]);
    if (!anchor || !surface) return null;
    return [Math.round(surface.x - anchor.x), Math.round(surface.y - (anchor.y + anchor.height))];
  };
  await expect.poll(offsets).toEqual([6, 12]);
  const initialY = (await trigger.boundingBox())!.y;
  await workspace.evaluate((element) => {
    element.scrollTop = 24;
  });
  await expect.poll(async () => (await trigger.boundingBox())!.y).toBeLessThan(initialY - 15);
  await expect.poll(offsets).toEqual([6, 12]);

  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(workspace).toBeAttached();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).not.toHaveAttribute('aria-controls', /.+/);
  await expectHealthy(page, health);
});

test('keyboard commits the active filtered option inside a dialog-local combobox', async ({
  page,
}) => {
  await boot(page, '/overlays');
  await activate(page, 'open-dialog');
  const dialog = page.getByRole('dialog');
  const search = dialog.getByRole('combobox', { name: 'Search fruit in dialog' });
  await search.fill('ap');
  const listbox = dialog.getByTestId('dialog-portal').getByRole('listbox');
  await expect(listbox.getByRole('option')).toHaveCount(3);
  const apricot = listbox.getByRole('option', { name: 'Apricot' });
  const appleId = await listbox.getByRole('option', { name: 'Apple' }).getAttribute('id');
  await expect(search).toHaveAttribute('aria-activedescendant', appleId!);
  await search.press('ArrowDown');
  await expect(search).toHaveAttribute(
    'aria-activedescendant',
    (await apricot.getAttribute('id'))!,
  );
  await search.press('Enter');
  await expect(dialog.getByTestId('searched-fruit')).toHaveText('Apricot');
  await expect(listbox).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('virtual select restores an offscreen value and navigates to the first logical row', async ({
  page,
}) => {
  await boot(page, '/overlays');
  const trigger = page.getByRole('button', { name: 'Choose virtual item' });
  await trigger.focus();
  await trigger.press('Enter');
  const listbox = page.getByRole('listbox', { name: 'Virtual select results' });
  await expect(listbox).toBeFocused();
  const offscreen = listbox.getByRole('option', { name: 'Item 9998', exact: true });
  await expect(offscreen).toHaveAttribute('aria-posinset', '9999');
  await expect(listbox).toHaveAttribute(
    'aria-activedescendant',
    (await offscreen.getAttribute('id'))!,
  );
  expect(await listbox.getByRole('option').count()).toBeLessThan(20);
  await listbox.press('Home');
  const first = listbox.getByRole('option', { name: 'Item 0', exact: true });
  await expect(listbox).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id'))!);
  await listbox.press('Enter');
  await expect(page.getByTestId('virtual-selected')).toHaveText('Item 0');
  await expect(trigger).toBeFocused();
});

test('virtual combobox filters the logical set and never commits an unmounted previous row', async ({
  page,
}) => {
  await boot(page, '/overlays');
  const input = page.getByRole('combobox', { name: 'Filter virtual items' });
  await input.fill('Item 99');
  const listbox = page.getByRole('listbox', { name: 'Virtual combobox results' });
  await expect(listbox).toBeVisible();
  const first = listbox.getByRole('option', { name: 'Item 99', exact: true });
  await expect(input).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id'))!);
  await input.evaluate((element) => {
    // Both events run before Angular can mount the requested row. A stale DOM selection
    // implementation would close the listbox and commit the original option.
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', ctrlKey: true, bubbles: true }),
    );
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await expect(page.getByTestId('virtual-choice')).toBeEmpty();
  await expect(listbox).toBeVisible();
  const last = listbox.getByRole('option', { name: 'Item 9998', exact: true });
  await expect(input).toHaveAttribute('aria-activedescendant', (await last.getAttribute('id'))!);
  await input.press('Enter');
  await expect(page.getByTestId('virtual-choice')).toHaveText('Item 9998');
});

test('Toast keeps retained notifications outside live regions and promotes according to policy', async ({
  page,
}) => {
  await boot(page, '/overlays');
  await page.getByRole('button', { name: 'Show newest notifications' }).click();
  const live = page.locator('qz-toast').getByRole('status');
  await expect(live).toHaveText(['Notice 4', 'Notice 5', 'Notice 6']);
  await page.getByRole('button', { name: 'Dismiss notice 4' }).click();
  await expect(live).toHaveText(['Notice 3', 'Notice 5', 'Notice 6']);
  await page.getByRole('button', { name: 'Show FIFO notifications' }).click();
  await expect(live).toHaveText(['Notice 1', 'Notice 2', 'Notice 3']);
  await page.getByRole('button', { name: 'Dismiss notice 1' }).click();
  await expect(live).toHaveText(['Notice 2', 'Notice 3', 'Notice 4']);
  await axe(page, 'qz-toast-container');
});

test('programmatic virtual activation supersedes initialization in the same open session', async ({
  page,
}) => {
  await boot(page, '/overlays');
  await page.getByRole('button', { name: 'Open Select at item 25' }).click();
  const select = page.getByRole('listbox', { name: 'Virtual select results' });
  const selectedRow = select.getByRole('option', { name: 'Item 25', exact: true });
  await expect(select).toHaveAttribute(
    'aria-activedescendant',
    (await selectedRow.getAttribute('id'))!,
  );
  await select.press('Escape');

  await page.getByRole('button', { name: 'Open Combobox at item 25' }).click();
  const combo = page.getByRole('listbox', { name: 'Virtual combobox results' });
  const comboRow = combo.getByRole('option', { name: 'Item 25', exact: true });
  const input = page.getByRole('combobox', { name: 'Filter virtual items' });
  await expect(input).toHaveAttribute(
    'aria-activedescendant',
    (await comboRow.getAttribute('id'))!,
  );
});
