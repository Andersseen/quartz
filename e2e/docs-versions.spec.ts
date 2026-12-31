import { test, expect } from './support/test';
import { gotoReady } from './support/readiness';

/**
 * Version-aware documentation (0.33). `main` is ahead of npm: every docs page names the published
 * version and the candidate, and pages with a behaviour that differs say so. The state right after a
 * publication (no notice) is covered by the component and `version-compat` tests.
 */
test.describe('Documentation versions', () => {
  test('every docs page names the published version and the candidate', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/checkbox', { heading: 'Checkbox' });
    const bar = page.getByRole('region', { name: 'Documentation version' });
    await expect(bar).toContainText('0.22.0 candidate');
    await expect(bar).toContainText('npm installs 0.21.0');
    await gotoReady(page, '/docs/reference/versions', { heading: 'Versions and availability' });
    await expect(page.getByRole('heading', { name: 'Evaluating the candidate' })).toBeVisible();
  });

  test('a page with a behaviour difference names it', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/combobox', { heading: 'Combobox' });
    await expect(page.getByText('Differs in the published 0.21.0.').first()).toBeVisible();
  });

  test('the API reference shows the former candidate symbols as published', async ({ page }) => {
    await gotoReady(page, '/docs/reference/api/core/qz-id-generator');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
    await gotoReady(page, '/docs/reference/api/core/overlay-service');
    await expect(page.getByText('Available in the published').first()).toBeVisible();
    await expect(page.getByRole('main')).toContainText('createWithElement');
  });
});
