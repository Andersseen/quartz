import { test, expect } from './support/test';
import { expectRoute, gotoReady } from './support/readiness';

/**
 * Version-aware documentation (0.33): every docs page names the published version. While `main`
 * holds an unpublished candidate the bar also names it and marks what differs; that state is covered
 * by the component and `version-compat` unit tests.
 */
test.describe('Documentation versions', () => {
  test('every docs page names the published version', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/checkbox', { heading: 'Checkbox' });
    const bar = page.getByRole('region', { name: 'Documentation version' });
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('Describes the published 0.20.0');
    await expect(bar).toHaveAttribute('data-page-availability', 'unchanged');
  });

  test('the API reference shows the former candidate symbols as published', async ({ page }) => {
    await gotoReady(page, '/docs/reference/api/core/qz-id-generator');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
    await gotoReady(page, '/docs/reference/api/core/overlay-service');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
    await expect(page.getByRole('main')).toContainText('createWithElement');
  });

  test('"What differs" is reachable from the keyboard and lists the differences', async ({
    page,
  }) => {
    await gotoReady(page, '/docs/primitives/menu', { heading: 'Menu' });
    const link = page
      .getByRole('region', { name: 'Documentation version' })
      .getByRole('link', { name: 'What differs' });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expectRoute(page, '/docs/reference/versions', 'Versions and availability');
    await expect(page.getByRole('heading', { name: 'Using the published version' })).toBeVisible();
  });

  test('the bar wraps on a phone without horizontal scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await gotoReady(page, '/docs/primitives/form-field', { heading: 'FormField' });
    const bar = page.getByRole('region', { name: 'Documentation version' });
    await expect(bar).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
