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
    await expect(bar).toContainText('npm installs 0.16.0');
    await expect(bar).toHaveAttribute('data-page-availability', 'unchanged');
  });

  test('a page with candidate-only API is labelled in the bar and in the content', async ({
    page,
  }) => {
    await gotoReady(page, '/docs/primitives/combobox', { heading: 'Combobox' });
    const bar = page.getByRole('region', { name: 'Documentation version' });
    await expect(bar).toContainText('ComboboxStatusDirective');
    await expect(page.getByText('Unreleased: 0.17.0 candidate only.').first()).toBeVisible();
    // The stable imports block no longer lists the candidate-only directive.
    await expect(page.locator('pre').first()).not.toContainText('ComboboxStatusDirective');
  });

  test('a page with a behaviour difference names it', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/navbar', { heading: 'Navbar' });
    await expect(page.getByRole('region', { name: 'Documentation version' })).toHaveAttribute(
      'data-page-availability',
      'behaviour',
    );
    await expect(page.getByText('Differs in the published 0.16.0.').first()).toBeVisible();
  });

  test('the API reference marks candidate-only symbols', async ({ page }) => {
    await gotoReady(page, '/docs/reference/api/core/qz-id-generator');
    await expect(page.getByText('Unreleased: 0.17.0 candidate only.').first()).toBeVisible();
    await gotoReady(page, '/docs/reference/api/core/overlay-service');
    await expect(page.getByText('Unreleased: 0.17.0 candidate only.').first()).toBeVisible();
    await expect(page.getByRole('main')).toContainText('createWithElement');
    await gotoReady(page, '/docs/reference/api/core/focus-trap');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
  });

  test('"What differs" is reachable from the keyboard and lists the differences', async ({
    page,
  }) => {
    await gotoReady(page, '/docs/primitives/toast', { heading: 'Toast' });
    const link = page
      .getByRole('region', { name: 'Documentation version' })
      .getByRole('link', { name: 'What differs' });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expectRoute(page, '/docs/reference/versions', 'Versions and availability');
    await expect(page.getByRole('heading', { name: 'Evaluating the candidate' })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('QzIdGenerator');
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
