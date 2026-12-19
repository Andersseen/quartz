import { test, expect } from './support/test';
import { expectRoute, gotoReady } from './support/readiness';

/**
 * Version-aware documentation (0.33): the docs are built from `main`, which is ahead of npm. Every
 * docs page names the published version; pages that show candidate-only API or a behaviour that
 * differs say so, and the reference pages carry the availability from the generated record.
 */
test.describe('Documentation versions', () => {
  test('every docs page names the published version and the candidate', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/checkbox', { heading: 'Checkbox' });
    const bar = page.getByRole('region', { name: 'Documentation version' });
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('0.20.0 candidate');
    await expect(bar).toContainText('npm installs 0.19.0');
    await expect(bar).toHaveAttribute('data-page-availability', 'unchanged');
  });

  test('a page with a behaviour difference names it', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/menu', { heading: 'Menu' });
    await expect(page.getByRole('region', { name: 'Documentation version' })).toHaveAttribute(
      'data-page-availability',
      'candidate-only behaviour',
    );
    await expect(page.getByText('Differs in the published 0.19.0.').first()).toBeVisible();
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
    await expect(page.getByRole('heading', { name: 'Evaluating the candidate' })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('Pressing the trigger of an open menu');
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
