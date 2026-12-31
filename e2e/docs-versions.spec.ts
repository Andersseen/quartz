import { test, expect } from './support/test';
import { gotoReady } from './support/readiness';

/**
 * Version-aware documentation (0.33). While `main` matches npm there is no notice; the notice shown
 * while `main` holds an unpublished candidate is covered by the component and `version-compat` tests.
 */
test.describe('Documentation versions', () => {
  test('there is no version notice while the documentation matches npm', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/checkbox', { heading: 'Checkbox' });
    await expect(page.getByRole('region', { name: 'Documentation version' })).toHaveCount(0);
    await gotoReady(page, '/docs/reference/versions', { heading: 'Versions and availability' });
    await expect(page.getByRole('heading', { name: 'Using the published version' })).toBeVisible();
  });

  test('the API reference shows the former candidate symbols as published', async ({ page }) => {
    await gotoReady(page, '/docs/reference/api/core/qz-id-generator');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
    await gotoReady(page, '/docs/reference/api/core/overlay-service');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
    await expect(page.getByRole('main')).toContainText('createWithElement');
  });
});
