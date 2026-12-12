import { expect, test } from './fixture';
import type { Locator, Page } from '@playwright/test';
import { axe, boot, expectHealthy } from './helpers';

/**
 * Additional public surface (0.27): Virtual Scroll, native Drag & Drop + accessible alternatives,
 * Tree, Navbar, Stepper. NOT Volt-required rows — deliberately absent from consumer/evidence-map.json.
 * Real drag gestures are driven with Playwright's pointer input (native HTML drag-and-drop); where
 * an engine cannot start a native drag from Playwright the test says so explicitly instead of
 * skipping silently.
 */

const out = (page: Page, id: string) => page.getByTestId(id);

/**
 * Real pointer-driven native drag. Playwright's `dragTo` jumps straight to the target, which
 * Firefox does not turn into dragenter/dragover/drop; moving in steps (as a person would) does,
 * and it also exercises the nested dragenter/dragleave traffic of the rows.
 */
async function nativeDrag(
  page: Page,
  source: Locator,
  target: Locator,
  offset?: { x: number; y: number },
): Promise<void> {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = to.x + (offset?.x ?? to.width / 2);
  const y = to.y + (offset?.y ?? to.height / 2);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 5 });
  await page.mouse.move(x, y, { steps: 15 });
  await page.mouse.move(x + 1, y + 1, { steps: 3 });
  await page.mouse.up();
}
const num = async (page: Page, id: string) => Number(await out(page, id).textContent());

test.describe('virtual scroll (installed package)', () => {
  test('renders a window of a 10,000-row collection and follows real scrolling', async ({
    page,
  }) => {
    const health = await boot(page, '/surface');
    expect(await num(page, 'vs-count')).toBe(10_000);
    const initial = await num(page, 'vs-rendered');
    expect(initial).toBeGreaterThan(0);
    expect(initial).toBeLessThan(40);
    expect(await page.getByTestId('vs-row').count()).toBe(initial);

    const viewport = page.getByTestId('vs-viewport');
    await viewport.hover();
    // Engines differ in how far one wheel tick scrolls (Firefox: ~150px), so keep turning it.
    for (let tick = 0; tick < 30; tick++) await page.mouse.wheel(0, 400);
    await expect.poll(() => num(page, 'vs-start')).toBeGreaterThan(50);
    await expect(page.getByTestId('vs-row').first()).not.toHaveText(/Row 0\b/);
    expect(await num(page, 'vs-rendered')).toBeLessThan(40);
    // DOM rows are exactly the window — no unbounded growth.
    const windowCounts = await page.evaluate(() => ({
      mounted: document.querySelectorAll('[data-testid="vs-row"]').length,
      reported: Number(document.querySelector('[data-testid="vs-rendered"]')?.textContent),
    }));
    expect(windowCounts.mounted).toBe(windowCounts.reported);
    expect(windowCounts.mounted).toBeLessThan(40);
    await expectHealthy(page, health);
  });

  test('imperative scrolling lands on the item and at the very end', async ({ page }) => {
    await boot(page, '/surface');
    await page.getByRole('button', { name: 'Scroll to 5000' }).click();
    await expect(page.getByTestId('vs-row').filter({ hasText: /^\s*Row 5000\s*$/ })).toBeVisible();
    await page.getByRole('button', { name: 'Scroll to bottom' }).click();
    await expect(page.getByTestId('vs-row').filter({ hasText: /^\s*Row 9999\s*$/ })).toBeVisible();
  });

  test('item replacement and shrink never leave a blank viewport', async ({ page }) => {
    await boot(page, '/surface');
    await page.getByRole('button', { name: 'Scroll to bottom' }).click();
    await expect(page.getByTestId('vs-row').filter({ hasText: /^\s*Row 9999\s*$/ })).toBeVisible();

    await page.getByRole('button', { name: 'Shrink to 12 rows' }).click();
    await expect.poll(() => page.getByTestId('vs-row').count()).toBeGreaterThan(0);
    await expect(page.getByTestId('vs-row').last()).toHaveText(/Row 11\s*$/);
    expect(await num(page, 'vs-height')).toBe(12 * 40);

    await page.getByRole('button', { name: 'Replace items' }).click();
    await expect(page.getByTestId('vs-row').first()).toContainText('Replaced');
    expect(await num(page, 'vs-count')).toBe(10_000);
  });

  test('container resize and hidden → visible re-measure the window', async ({ page }) => {
    await boot(page, '/surface');
    const small = await num(page, 'vs-rendered');
    await page.getByRole('button', { name: 'Resize viewport' }).click();
    await expect.poll(() => num(page, 'vs-rendered')).toBeGreaterThan(small);

    await page.getByRole('button', { name: 'Toggle hidden' }).click();
    await expect(page.getByTestId('vs-viewport')).toBeHidden();
    await page.getByRole('button', { name: 'Toggle hidden' }).click();
    await expect(page.getByTestId('vs-viewport')).toBeVisible();
    await expect.poll(() => num(page, 'vs-rendered')).toBeGreaterThan(small);
    // The visible window covers the whole viewport: last row bottom reaches the viewport bottom.
    const covered = await page.evaluate(() => {
      const viewport = document.querySelector('[data-testid="vs-viewport"]') as HTMLElement;
      const rows = Array.from(viewport.querySelectorAll('[data-testid="vs-row"]'));
      const last = rows.at(-1)!.getBoundingClientRect();
      return last.bottom >= viewport.getBoundingClientRect().bottom;
    });
    expect(covered).toBe(true);
  });

  test('destroying the viewport disconnects its ResizeObserver', async ({ page }) => {
    await page.addInitScript(() => {
      const Native = window.ResizeObserver;
      const live = new Set<object>();
      (window as unknown as { __liveObservers: () => number }).__liveObservers = () => live.size;
      window.ResizeObserver = class extends Native {
        constructor(cb: ResizeObserverCallback) {
          super(cb);
          live.add(this);
        }
        override disconnect(): void {
          live.delete(this);
          super.disconnect();
        }
      };
    });
    const health = await boot(page, '/surface');
    const live = () =>
      page.evaluate(() =>
        (window as unknown as { __liveObservers: () => number }).__liveObservers(),
      );
    const mounted = await live();
    await page.getByRole('button', { name: 'Mount / unmount' }).click();
    await expect(page.getByTestId('vs-viewport')).toHaveCount(0);
    expect(await live()).toBe(mounted - 1);
    await page.getByRole('button', { name: 'Mount / unmount' }).click();
    await expect(page.getByTestId('vs-viewport')).toBeVisible();
    expect(await live()).toBe(mounted);
    await expectHealthy(page, health);
  });

  test('has no axe violations (focusable scroll region with an accessible name)', async ({
    page,
  }) => {
    await boot(page, '/surface');
    await axe(page, '[aria-labelledby="vs-h"]');
  });
});

test.describe('drag and drop (installed package)', () => {
  const titles = (page: Page, list: 'todo' | 'done') =>
    page
      .getByTestId(`dnd-${list}`)
      .locator('li > span:nth-child(2)')
      .allTextContents()
      .then((all) => all.map((t) => t.trim()));

  test('a real native drag from the handle moves a task to the other list', async ({
    page,
    browserName,
  }) => {
    const health = await boot(page, '/surface');
    await nativeDrag(page, page.getByTestId('grip-t1'), page.getByTestId('dnd-done'));
    await expect
      .poll(() => titles(page, 'done'), { message: `${browserName} native drag` })
      .toContain('Write docs');
    await expect(page.getByTestId('dnd-status')).toContainText('Moved "Write docs" to Done');
    // No stale global drag state or leaked drag image once the gesture is over.
    await expect(page.locator('.qz-dragging, [data-qz-dragging]')).toHaveCount(0);
    await expect(page.locator('body > [aria-hidden="true"]')).toHaveCount(0);
    await expect(page.locator('[data-qz-drag-over]')).toHaveCount(0);
    await expectHealthy(page, health);
  });

  test('reordering inside a list by dragging respects the drop position', async ({ page }) => {
    await boot(page, '/surface');
    await nativeDrag(page, page.getByTestId('grip-t3'), page.locator('[data-task="t1"]'), {
      x: 40,
      y: 2,
    });
    await expect.poll(() => titles(page, 'todo')).toEqual(['Review PR', 'Write docs', 'Ship fix']);
  });

  test('pressing the row body (not the handle) does not start a drag', async ({ page }) => {
    await boot(page, '/surface');
    await nativeDrag(
      page,
      page.locator('[data-task="t1"] > span:nth-child(2)'),
      page.getByTestId('dnd-done'),
    );
    await expect.poll(() => titles(page, 'todo')).toEqual(['Write docs', 'Ship fix', 'Review PR']);
  });

  test('keyboard: move up/down with buttons, focus stays, completion is announced', async ({
    page,
  }) => {
    await boot(page, '/surface');
    const down = page.getByRole('button', { name: 'Move Write docs down' });
    await down.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => titles(page, 'todo')).toEqual(['Ship fix', 'Write docs', 'Review PR']);
    await expect(page.getByTestId('dnd-status')).toHaveText(
      'Moved "Write docs" to To do, position 2 of 3.',
    );
    await expect(page.getByRole('button', { name: 'Move Write docs down' })).toBeFocused();

    await page.keyboard.press('Space');
    await expect.poll(() => titles(page, 'todo')).toEqual(['Ship fix', 'Review PR', 'Write docs']);
    // At the end the "down" button is disabled; focus falls back to an enabled control of the item.
    await expect(page.locator('[data-task="t1"] button:focus')).toHaveCount(1);
  });

  test('keyboard: transferring an item between collections without dragging', async ({ page }) => {
    await boot(page, '/surface');
    const transfer = page.getByRole('button', { name: 'Move Ship fix to Done' });
    await transfer.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => titles(page, 'done')).toEqual(['Ship fix', 'Plan sprint']);
    await expect.poll(() => titles(page, 'todo')).toEqual(['Write docs', 'Review PR']);
    await expect(page.getByTestId('dnd-status')).toContainText('Moved "Ship fix" to Done');
    await expect(page.getByRole('button', { name: 'Move Ship fix to To do' })).toBeFocused();
  });

  test('has no axe violations', async ({ page }) => {
    await boot(page, '/surface');
    await axe(page, '[aria-labelledby="dnd-h"]');
  });
});

test.describe('drag and drop: touch alternative', () => {
  test.use({ hasTouch: true });

  test('a tap on the move buttons works without any drag gesture', async ({ page }) => {
    await boot(page, '/surface');
    await page.getByRole('button', { name: 'Move Review PR to Done' }).tap();
    await expect(page.getByTestId('dnd-done').getByText('Review PR')).toBeVisible();
    await page.getByRole('button', { name: 'Move Write docs down' }).tap();
    await expect(page.getByTestId('dnd-status')).toContainText('Moved "Write docs"');
  });
});

test.describe('tree (installed package)', () => {
  const item = (page: Page, name: string | RegExp) => page.getByRole('treeitem', { name }).first();

  test('nested selection and keyboard stay on the intended node', async ({ page }) => {
    const health = await boot(page, '/surface');
    await expect(page.locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1);

    await page
      .getByRole('treeitem', { name: /main\.ts/ })
      .locator('> span')
      .first()
      .click();
    await expect(item(page, /main\.ts/)).toHaveAttribute('aria-selected', 'true');
    await expect(item(page, /^app\b/)).toHaveAttribute('aria-selected', 'false');
    await expect(item(page, /^src\b/)).toHaveAttribute('aria-selected', 'false');
    await expect(item(page, /^src\b/)).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, /^app\b/)).toHaveAttribute('aria-expanded', 'true');

    await item(page, /main\.ts/).focus();
    await page.keyboard.press('ArrowUp');
    await expect(item(page, /^app\b/)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(item(page, /main\.ts/)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(item(page, /^src\b/)).toBeFocused();
    await page.keyboard.press('End');
    // The last *enabled* node: "archive" is disabled and skipped.
    await expect(item(page, /^flaky\b/)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(item(page, /^flaky\b/)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('tree-actions')).toHaveText('');
    await expectHealthy(page, health);
  });

  test('buttons inside a custom node template do not select or collapse the row', async ({
    page,
  }) => {
    await boot(page, '/surface');
    await page.getByRole('button', { name: 'Action app' }).click();
    await expect(page.getByTestId('tree-actions')).toHaveText('app');
    await expect(item(page, /^app\b/)).toHaveAttribute('aria-selected', 'false');
    await expect(item(page, /^app\b/)).toHaveAttribute('aria-expanded', 'true');
  });

  test('a disabled node is neither focusable nor expandable', async ({ page }) => {
    await boot(page, '/surface');
    const archive = item(page, /^archive\b/);
    await expect(archive).toHaveAttribute('aria-disabled', 'true');
    await expect(archive).toHaveAttribute('tabindex', '-1');
  });

  test('lazy loading: one request, busy state, children, no reload on re-expand', async ({
    page,
  }) => {
    const health = await boot(page, '/surface');
    const lazy = item(page, /^lazy\b/);
    await lazy.focus();
    await page.keyboard.press('ArrowRight');
    await expect(lazy).toHaveAttribute('aria-busy', 'true');
    await page.keyboard.press('ArrowRight'); // pending: no second request
    await expect(page.getByTestId('tree-lazy-calls')).toHaveText('1');
    await page.keyboard.press('F9'); // finish the pending load
    await expect(page.getByRole('treeitem', { name: /loaded-one/ })).toBeVisible();
    await expect(lazy).not.toHaveAttribute('aria-busy', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('treeitem', { name: /loaded-one/ })).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('treeitem', { name: /loaded-one/ })).toBeVisible();
    await expect(page.getByTestId('tree-lazy-calls')).toHaveText('1');
    await expectHealthy(page, health);
  });

  test('lazy loading: failure offers retry, which recovers', async ({ page }) => {
    await boot(page, '/surface');
    const flaky = item(page, /^flaky\b/);
    await flaky.focus();
    await page.keyboard.press('ArrowRight');
    await expect(flaky).toHaveAttribute('data-qz-load-state', 'error');
    await expect(flaky).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Retry flaky' }).click();
    await expect(page.getByRole('treeitem', { name: /recovered/ })).toBeVisible();
    await expect(page.getByTestId('tree-flaky-calls')).toHaveText('2');
  });

  test('has no axe violations', async ({ page }) => {
    await boot(page, '/surface');
    await axe(page, '[aria-labelledby="tree-h"]');
  });
});

test.describe('navbar (installed package)', () => {
  test('mobile: the closed menu is out of the tab order; open/Escape/focus restoration', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const health = await boot(page, '/surface');
    const trigger = out(page, 'nb-trigger');
    const menu = out(page, 'nb-menu');
    await expect(trigger).toBeVisible();
    await expect(menu).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toHaveAttribute('aria-controls', (await menu.getAttribute('id'))!);
    // 0.28: a disclosure of links is not a menu widget — no popup announcement, native button.
    await expect(trigger).not.toHaveAttribute('aria-haspopup');
    await expect(trigger).not.toHaveAttribute('role');
    expect(await trigger.evaluate((el) => el.tagName)).toBe('BUTTON');

    // Hidden menu links are not reachable with Tab.
    await trigger.focus();
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('[data-testid="nb-menu"]') !== null,
      ),
      'focus moved into the hidden menu',
    ).toBe(false);

    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toBeVisible();
    await expect(page.getByRole('link', { name: 'Forms (menu)' })).toBeFocused();
    await expect(trigger).not.toHaveAttribute('aria-haspopup');
    await axe(page, '[aria-labelledby="nb-h"]');

    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
    await expectHealthy(page, health);
  });

  test('outside click dismisses; crossing the breakpoint closes an open menu, repeatedly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await boot(page, '/surface');
    const trigger = out(page, 'nb-trigger');
    await trigger.click();
    await expect(out(page, 'nb-state')).toHaveText('menu-open');
    await page.getByRole('heading', { name: 'Stepper', exact: false }).first().click();
    await expect(out(page, 'nb-state')).toHaveText('menu-closed');

    for (let round = 0; round < 3; round++) {
      await trigger.click();
      await expect(out(page, 'nb-state')).toHaveText('menu-open');
      await page.setViewportSize({ width: 1200, height: 800 });
      await expect(out(page, 'nb-state')).toHaveText('menu-closed');
      await expect(page.getByRole('link', { name: 'Forms', exact: true }).first()).toBeVisible();
      await page.setViewportSize({ width: 390, height: 800 });
      await expect(trigger).toBeVisible();
      await expect(out(page, 'nb-state')).toHaveText('menu-closed');
    }
  });

  test('sticky/scrolled state follows page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 500 });
    await boot(page, '/surface');
    const nav = out(page, 'navbar');
    await expect(nav).not.toHaveAttribute('data-qz-scrolled', '');
    await nav.evaluate((el) => el.scrollIntoView());
    await page.mouse.wheel(0, 200);
    await expect(nav).toHaveAttribute('data-qz-scrolled', '');
    await expect(nav).toHaveAttribute('data-qz-responsive', 'desktop');
  });
});

test.describe('stepper (installed package)', () => {
  const stepper = (page: Page) => out(page, 'stepper');
  const trigger = (page: Page, name: string) =>
    stepper(page).getByRole('button', { name, exact: true });

  test('linear navigation is driven by Angular Forms validity', async ({ page }) => {
    const health = await boot(page, '/surface');
    await expect(out(page, 'stepper-value')).toHaveText('account');
    await trigger(page, 'Review').click();
    await expect(out(page, 'stepper-value')).toHaveText('account');
    await stepper(page).getByRole('button', { name: 'Next' }).click();
    await expect(out(page, 'stepper-value')).toHaveText('account');

    await out(page, 'step-name').fill('Ada');
    await out(page, 'step-email').fill('not-an-email');
    await stepper(page).getByRole('button', { name: 'Next' }).click();
    await expect(out(page, 'stepper-value')).toHaveText('account');

    await out(page, 'step-email').fill('ada@example.com');
    await stepper(page).getByRole('button', { name: 'Next' }).click();
    await expect(out(page, 'stepper-value')).toHaveText('review');
    await expect(trigger(page, 'Review')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByRole('region', { name: 'Review' })).toBeVisible();

    // Going back is always allowed; invalidating the step closes the way forward again.
    await trigger(page, 'Account').click();
    await out(page, 'step-email').fill('');
    await trigger(page, 'Review').click();
    await expect(out(page, 'stepper-value')).toHaveText('account');
    await expectHealthy(page, health);
  });

  test('keys typed in a panel field belong to the field, not to step navigation', async ({
    page,
  }) => {
    await boot(page, '/surface');
    // Record whether anything cancelled the key before the browser could act on it.
    await page.evaluate(() => {
      const w = window as unknown as { __cancelled: string[] };
      w.__cancelled = [];
      document.addEventListener('keydown', (e) => {
        if (e.defaultPrevented) w.__cancelled.push(e.key);
      });
    });
    const name = out(page, 'step-name');
    await name.fill('abcdef');
    await name.focus();
    for (const key of ['End', 'ArrowLeft', 'ArrowRight', 'Home', 'a'])
      await page.keyboard.press(key);
    await expect(name).toBeFocused();
    expect(
      await page.evaluate(() => (window as unknown as { __cancelled: string[] }).__cancelled),
    ).toEqual([]);
    await expect(out(page, 'stepper-value')).toHaveText('account');
  });

  test('dynamic step: insertion respects linear order; removing the active step recovers backwards', async ({
    page,
  }) => {
    await boot(page, '/surface');
    await out(page, 'step-name').fill('Ada');
    await out(page, 'step-email').fill('ada@example.com');
    await out(page, 'step-toggle-extra').click();
    await expect(trigger(page, 'Extra')).toBeVisible();

    // Review now sits behind an incomplete Extra step.
    await trigger(page, 'Review').click();
    await expect(out(page, 'stepper-value')).toHaveText('account');
    await trigger(page, 'Extra').click();
    await expect(out(page, 'stepper-value')).toHaveText('extra');

    // Remove the active step: recovery picks the nearest reachable step before it, never ahead.
    await out(page, 'step-toggle-extra').click();
    await expect(trigger(page, 'Extra')).toHaveCount(0);
    await expect(out(page, 'stepper-value')).toHaveText('account');
  });

  test('has no axe violations', async ({ page }) => {
    await boot(page, '/surface');
    await axe(page, '[aria-labelledby="stepper-h"]');
  });
});
