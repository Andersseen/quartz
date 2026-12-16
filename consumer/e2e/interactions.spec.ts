import { expect, test } from './fixture';
import { axe, boot, expectHealthy } from './helpers';

// 0.39 consumer-driven interaction contracts, verified against the installed package tarballs.

test.describe('interaction contracts (installed packages, hydrated)', () => {
  test('compound combobox: popup anchors to and matches the whole field', async ({ page }) => {
    const health = await boot(page, '/interactions');
    const input = page.getByRole('combobox', { name: 'City' });
    await input.focus();
    await page.keyboard.press('ArrowDown');
    const listbox = page.getByRole('listbox', { name: 'City results' });
    await expect(listbox).toBeVisible();

    const field = await page.getByTestId('city-field').boundingBox();
    const bare = await input.boundingBox();
    const popup = await listbox.boundingBox();
    expect(field && bare && popup).toBeTruthy();
    // Width matches the field (not the input), and the popup starts at the field's edge.
    expect(Math.abs(popup!.width - field!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(popup!.x - field!.x)).toBeLessThanOrEqual(1);
    expect(bare!.width).toBeLessThan(field!.width - 40);
    // Below the field's bottom edge (plus the default 4px offset), not the input's.
    expect(popup!.y).toBeGreaterThanOrEqual(field!.y + field!.height);

    // The semantic combobox is the input alone.
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('city-field')).not.toHaveAttribute('role', /./);
    await axe(page, '[data-testid="city-field"]');
    await expectHealthy(page, health);
  });

  test('compound combobox: pressing the toggle inside the anchor keeps one coherent open state', async ({
    page,
  }) => {
    await boot(page, '/interactions');
    const input = page.getByRole('combobox', { name: 'City' });
    await page.getByTestId('city-toggle').click();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await page.getByTestId('city-toggle').click();
    await expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  test('editing a selected label keeps the typed text and caret, and Forms see one change', async ({
    page,
  }) => {
    await boot(page, '/interactions');
    const input = page.getByRole('combobox', { name: 'City' });
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await page.getByRole('option', { name: 'Lisbon' }).click();
    await expect(input).toHaveValue('Lisbon');
    await expect(page.getByTestId('city-value')).toHaveText('Lisbon');
    await expect(page.getByTestId('city-dirty')).toHaveText('dirty');

    // Type in the middle: "Lis|bon" -> "Lisxbon", caret after the x.
    await input.focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.type('x');
    await expect(input).toHaveValue('Lisxbon');
    expect(await input.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(4);
    await expect(page.getByTestId('city-value')).toHaveText('none');
    await expect(page.getByTestId('city-commits')).toHaveText('2');

    // Delete at the end, still the user's text.
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await expect(input).toHaveValue('Lisxbo');

    // Choose another option: its label replaces the query.
    await input.fill('Mad');
    await page.getByRole('option', { name: 'Madrid' }).click();
    await expect(input).toHaveValue('Madrid');
    await expect(page.getByTestId('city-value')).toHaveText('Madrid');
  });

  test('virtualized select in a modal: repeated openings keep keyboard navigation and Escape ownership', async ({
    page,
  }) => {
    const health = await boot(page, '/interactions');
    await page.getByTestId('open-modal').focus();
    await page.keyboard.press('Enter');
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    const trigger = page.getByTestId('modal-select');

    for (let round = 0; round < 3; round++) {
      await trigger.focus();
      await page.keyboard.press('Enter');
      const list = page.getByRole('listbox', { name: 'Modal items' });
      await expect(list).toBeVisible();
      await expect(list).toBeFocused();
      const before = await list.getAttribute('aria-activedescendant');
      await page.keyboard.press('ArrowDown');
      await expect.poll(() => list.getAttribute('aria-activedescendant')).not.toBe(before);
      // Escape belongs to the innermost layer: the select closes, the modal stays.
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);
      await expect(modal).toBeVisible();
      await expect(trigger).toBeFocused();
    }

    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox', { name: 'Modal items' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(trigger).toContainText('Item');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByTestId('modal-choice')).toContainText('Item');
    await expect(page.getByTestId('open-modal')).toBeFocused();
    await expectHealthy(page, health);
  });

  test('menu with sibling submenu templates: item closes the tree, Escape closes one level', async ({
    page,
  }) => {
    const health = await boot(page, '/interactions');
    const trigger = page.getByTestId('menu-trigger');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu', { name: 'Actions' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'New' })).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('menu', { name: 'Share' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'More' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('menu', { name: 'More' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Deep' })).toBeFocused();

    // Escape closes only the deepest level and returns focus to the item that opened it.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu', { name: 'More' })).toHaveCount(0);
    await expect(page.getByRole('menu', { name: 'Share' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'More' })).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Copy link' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(page.getByTestId('menu-choice')).toHaveText('copy link');
    await expect(trigger).toBeFocused();
    await expect(page.getByTestId('menu-closed')).toHaveText('1');
    await expectHealthy(page, health);
  });

  test('menu: ArrowDown pressed straight after opening is not undone by the deferred focus', async ({
    page,
  }) => {
    await boot(page, '/interactions');
    const trigger = page.getByTestId('menu-trigger');
    await trigger.focus();
    // Same task: open, then move. The previously queued first-item focus must not win.
    await trigger.evaluate((el) => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      const menu = document.querySelector('[role="menu"]');
      menu?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    await expect(page.getByRole('menuitem', { name: 'Share' })).toBeFocused();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await expect(page.getByRole('menuitem', { name: 'Share' })).toBeFocused();
  });

  test('the installed overlay measures its surface by content, even inside a transformed container', async ({
    page,
  }) => {
    await boot(page, '/interactions');
    await page.getByTestId('menu-trigger').click();
    const menu = page.getByRole('menu', { name: 'Actions' });
    await expect(menu).toBeVisible();
    const wrapper = menu.locator('xpath=..');
    await expect(wrapper).toHaveCSS('max-width', await page.evaluate(() => `${innerWidth}px`));
    expect(await wrapper.getAttribute('style')).toContain('width: max-content');
    // The container becoming the containing block (a transform) must not wrap the surface.
    const widths = await page.evaluate(() => {
      const container = document.querySelector('[data-qz-overlay-container]') as HTMLElement;
      const surface = container.querySelector('[role="menu"]') as HTMLElement;
      const before = surface.getBoundingClientRect().width;
      container.style.transform = 'translate(0, 0)';
      const after = surface.getBoundingClientRect().width;
      container.style.transform = '';
      return { before, after };
    });
    expect(Math.abs(widths.after - widths.before)).toBeLessThanOrEqual(1);
  });
});
