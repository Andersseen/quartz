import { expect, test, type Page } from './support/test';

/**
 * The focused element is removed while its surface stays open: a wizard step inside a Dialog or a
 * Drawer, a Popover that changes its content, a menu item or a tree node that is deleted. Focus
 * must not fall to <body>. Runs against /e2e-focus-loss in Chromium, Firefox and WebKit.
 */

const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    if (!active || active === document.body) return 'body';
    const label = active.querySelector(':scope > .qz-tree-node__label');
    return active.id && !active.id.startsWith('qz-') && active.getAttribute('role') !== 'dialog'
      ? active.id
      : ((label ?? active).textContent?.trim() ?? '');
  });
const expectFocus = (page: Page, name: string) =>
  expect.poll(() => focused(page), { message: 'focused element' }).toBe(name);
const press = async (page: Page, id: string) => {
  await page.locator(`#${id}`).focus();
  await page.keyboard.press('Enter');
};

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e-focus-loss', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main[data-ready]')).toBeVisible();
  await expect(page.getByRole('treeitem', { name: 'Bread' })).toBeVisible();
});

for (const surface of ['wizard', 'drawer']) {
  test.describe(surface === 'wizard' ? 'Dialog' : 'Drawer', () => {
    test.beforeEach(async ({ page }) => {
      await press(page, `open-${surface}`);
      await expectFocus(page, 'next');
    });

    test('the next step takes focus on its first field', async ({ page }) => {
      await page.keyboard.press('Enter');
      await expectFocus(page, 'name');
      await page.keyboard.press('Escape');
      await expectFocus(page, `open-${surface}`);
    });

    test('a step without controls leaves focus on the panel', async ({ page }) => {
      await press(page, 'next-text');
      await expect
        .poll(() => page.evaluate(() => document.activeElement?.getAttribute('role')))
        .toBe('dialog');
    });

    test('focus moved by the application is respected', async ({ page }) => {
      await press(page, 'next-own');
      await expectFocus(page, 'email');
    });
  });
}

test('Dialog: focus the user had already dropped is not pulled back', async ({ page }) => {
  await press(page, 'open-wizard');
  await press(page, 'next-later');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await expect(page.locator('#name')).toBeVisible();
  expect(await focused(page)).toBe('body');
});

test.describe('nested dialogs', () => {
  test.beforeEach(async ({ page }) => {
    await press(page, 'open-list');
    await press(page, 'delete-Pear');
    await expectFocus(page, 'confirm-yes');
  });

  test('closing the upper one after its opener was removed returns to the lower one', async ({
    page,
  }) => {
    await page.keyboard.press('Enter');
    await expect(page.locator('#confirm-yes')).toHaveCount(0);
    await expectFocus(page, 'list-first');
  });

  test('a change in the lower one does not take focus from the upper one', async ({ page }) => {
    await press(page, 'confirm-behind');
    await expect(page.locator('#delete-Pear')).toHaveCount(0);
    await expectFocus(page, 'confirm-behind');
    await press(page, 'confirm-close');
    await expectFocus(page, 'list-first');
  });
});

test('a row menu that removes its own row returns focus to the dialog', async ({ page }) => {
  await press(page, 'open-list');
  await press(page, 'actions-Pear');
  await expectFocus(page, 'Remove Pear');
  await page.keyboard.press('Enter');
  await expect(page.locator('#actions-Pear')).toHaveCount(0);
  await expectFocus(page, 'list-first');
});

test('Popover: new content takes focus and Escape still returns to the trigger', async ({
  page,
}) => {
  await press(page, 'open-popover');
  await press(page, 'popover-next');
  await expectFocus(page, 'popover-name');
  await page.keyboard.press('Escape');
  await expectFocus(page, 'open-popover');
});

test('Menu: the nearest item takes focus and arrows keep working', async ({ page }) => {
  await press(page, 'open-menu');
  await expectFocus(page, 'Apple');
  await page.keyboard.press('ArrowDown');
  await expectFocus(page, 'Pear');
  await page.keyboard.press('Enter');
  await expectFocus(page, 'Plum');
  await page.keyboard.press('ArrowUp');
  await expectFocus(page, 'Apple');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expectFocus(page, 'Apple');
  await expect(page.getByRole('menu')).toBeVisible();
  // The last item: the empty menu holds focus, so Escape still closes it.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expectFocus(page, 'open-menu');
});

test('Tree: next sibling, then previous, then parent; arrows keep working', async ({ page }) => {
  await page.getByRole('treeitem', { name: 'Pear' }).last().focus();
  await expectFocus(page, 'Pear');
  await page.keyboard.press('Delete');
  await expectFocus(page, 'Plum');
  await page.keyboard.press('ArrowUp');
  await expectFocus(page, 'Apple');
  await page.keyboard.press('ArrowDown');
  await expectFocus(page, 'Plum');
  await page.keyboard.press('Delete');
  await expectFocus(page, 'Apple');
  await page.keyboard.press('Delete');
  await expectFocus(page, 'Fruit');
  await page.keyboard.press('ArrowDown');
  await expectFocus(page, 'Bread');
});
