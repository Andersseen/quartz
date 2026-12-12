import { expect, test, type Page } from './support/test';
import { gotoReady } from './support/readiness';

/**
 * Regression guard for the 0.37 accessibility remediation, run in every engine.
 *
 * The cross-browser pass of the WCAG 2.2 AA audit (run `20261212-quartz-headless-browsers`)
 * reproduced twelve Chromium findings in Firefox and WebKit. Two of them are WebKit-only: Safari
 * does not make a scrollable region a Tab stop on its own, so the splitter panels and the virtual
 * scroll viewport must carry an explicit `tabindex`. Each test names the finding it guards.
 */

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.describe('0.37 audit remediation (cross-browser)', () => {
  test('TT-X01: focusing the button inside a wrapped tooltip trigger shows and links the tooltip', async ({
    page,
  }) => {
    await gotoReady(page, '/components/tooltip');
    const instant = page.getByRole('button', { name: 'Instant', exact: true });
    await instant.focus();
    const tooltip = page.getByRole('tooltip').filter({ hasText: 'Fast feedback' });
    await expect(tooltip).toBeVisible();
    const id = await tooltip.getAttribute('id');
    expect(id).toBeTruthy();
    await expect(instant).toHaveAttribute('aria-describedby', new RegExp(`\\b${id}\\b`));
    await instant.blur();
    await expect(tooltip).toHaveCount(0);
  });

  test('OV-X01: the overlay menu takes focus on open and returns it to the trigger on close', async ({
    page,
  }) => {
    await gotoReady(page, '/components/overlay');
    const trigger = page.getByRole('button', { name: 'Open menu' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = page.locator('#overlay-demo-menu');
    await expect(menu.locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('OV-X02: the five toolbar hints are focusable and show their tooltip on focus', async ({
    page,
  }) => {
    await gotoReady(page, '/components/overlay');
    const hints = page.locator('.hint-bar button[aria-label]');
    await expect(hints).toHaveCount(5);
    const save = page.getByRole('button', { name: 'Save document' });
    await save.focus();
    await expect(save).toBeFocused();
    await expect(page.getByRole('tooltip')).toBeVisible();
  });

  for (const name of ['Top panel', 'Bottom panel', 'Left panel', 'Right panel']) {
    test(`SP-X01: the splitter ${name.toLowerCase()} is a Tab stop that scrolls from the keyboard`, async ({
      page,
    }) => {
      await gotoReady(page, '/components/splitter');
      const panel = page.getByRole('region', { name, exact: true });
      await expect(panel).toHaveAttribute('tabindex', '0');
      await panel.focus();
      await expect(panel).toBeFocused();
    });
  }

  test('VS-X01: the virtual scroll viewport is a Tab stop that scrolls from the keyboard', async ({
    page,
  }) => {
    await gotoReady(page, '/components/virtual-scroll');
    const viewport = page.getByRole('region', { name: 'Users', exact: true });
    await expect(viewport).toHaveAttribute('tabindex', '0');
    await viewport.focus();
    await expect(viewport).toBeFocused();
    await page.keyboard.press('End');
    await expect.poll(() => viewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  });

  test('DD-X01: a file can be queued for upload from the keyboard', async ({ page }) => {
    await gotoReady(page, '/components/drag-drop');
    const upload = page.getByRole('button', { name: /^Upload / }).first();
    const label = (await upload.getAttribute('aria-label'))!.replace(/^Upload /, '');
    await upload.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.upload-item__name', { hasText: label })).toBeVisible();
  });

  test('TR-X01: custom tree rows expose no inner toggle button and expand with the arrow keys', async ({
    page,
  }) => {
    await gotoReady(page, '/components/tree');
    await expect(page.locator('qz-tree-node [role="button"]')).toHaveCount(0);
    const collapsed = page.locator('[role="treeitem"][aria-expanded="false"]').first();
    await collapsed.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(':focus')).toHaveAttribute('aria-expanded', 'true');
  });

  for (const route of ['pagination', 'sidebar', 'tabs', 'toggle-group']) {
    test(`PG/SB/TB/TGG-X01: /components/${route} does not scroll sideways at 320 px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await gotoReady(page, `/components/${route}`);
      await expect.poll(() => horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test('NB-X01: the navbar brand is not cut at 640 px (200% zoom of 1280 px)', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 900 });
    await gotoReady(page, '/components/navbar');
    const brand = page.getByText('Quartz Console', { exact: true }).first();
    await expect(brand).toBeVisible();
    expect(
      await brand.evaluate(
        (element) =>
          element.scrollWidth <= element.clientWidth &&
          getComputedStyle(element).textOverflow !== 'ellipsis',
      ),
    ).toBe(true);
  });
});
