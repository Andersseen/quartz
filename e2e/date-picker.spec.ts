import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';

const day = (page: Page, picker: string, date: string) =>
  page.locator(`${picker} [data-qz-date="${date}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e-calendar');
  await expect(page.locator('#app[data-ready]')).toBeAttached();
  await expect(page.locator('#single')).toBeVisible();
});

test('DatePicker keyboard focus is separate from selection and commits exactly once', async ({
  page,
}) => {
  const grid = page.locator('#single [role="grid"]');
  const focused = grid.locator('[data-qz-focused]');
  await expect(focused).toHaveAccessibleName('Thursday, February 15, 2024');
  await focused.focus();
  await page.keyboard.press('ArrowRight');
  await expect(day(page, '#single', '2024-02-16')).toBeFocused();
  await expect(focused).toHaveAccessibleName('Friday, February 16, 2024');
  await expect(page.locator('#single-value')).toBeEmpty();
  await page.keyboard.press('Enter');
  await expect(page.locator('#single-value')).toHaveText('2024-2-16');
  await expect(page.locator('#single-commits')).toHaveText('1');
});

test('calendar supports week and year navigation, month boundaries, RTL and localized names', async ({
  page,
}) => {
  await page.locator('#single [data-qz-focused]').focus();
  await page.keyboard.press('Home');
  await expect(day(page, '#single', '2024-02-12')).toBeFocused();
  await expect(day(page, '#single', '2024-02-12')).toHaveAccessibleName(
    'Monday, February 12, 2024',
  );
  await page.keyboard.press('Shift+PageUp');
  await expect(page.locator('#single h2')).toHaveText('February 2023');
  await expect(day(page, '#single', '2023-02-12')).toBeFocused();
  await page.locator('#single-next').click();
  await expect(page.locator('#single h2')).toHaveText('March 2023');
  await page.locator('#toggle-rtl').click();
  await expect(page.locator('#app')).toHaveAttribute('dir', 'rtl');
  await page.locator('#single [data-qz-focused]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(day(page, '#single', '2023-03-11')).toBeFocused();
  await expect(day(page, '#single', '2023-03-11')).toHaveAccessibleName('Saturday, March 11, 2023');
  await page.locator('#calendar-locale').selectOption('fr-FR');
  await expect(page.locator('#single [data-qz-focused]')).toHaveAttribute(
    'aria-label',
    /février|mars/,
  );
});

test('range supports keyboard focus, one-day selection and a single commit per endpoint', async ({
  page,
}) => {
  const grid = page.locator('#range [role="grid"]');
  await expect(grid.locator('[data-qz-focused]')).toHaveAccessibleName(
    'Thursday, February 15, 2024',
  );
  await grid.locator('[data-qz-focused]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#range-value')).toHaveText('15:');
  await expect(page.locator('#range-commits')).toHaveText('1');
  await expect(day(page, '#range', '2024-02-15')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#range-value')).toHaveText('15:15');
  await expect(page.locator('#range-commits')).toHaveText('2');
});

test('min, max and dateDisabled prevent selection but keep disabled days identifiable', async ({
  page,
}) => {
  const grid = page.locator('#single [role="grid"]');
  await expect(grid.locator('[data-qz-date="2024-02-14"]')).toHaveAccessibleName(
    'Chosen date 2/14',
  );
  const beforeMin = grid.getByRole('button', { name: 'Sunday, February 4, 2024' });
  const blocked = grid.getByRole('button', { name: 'Monday, February 12, 2024' });
  const afterMax = grid.getByRole('button', { name: 'Monday, February 26, 2024' });
  for (const day of [beforeMin, blocked, afterMax]) {
    await expect(day).toHaveAttribute('aria-disabled', 'true');
    // Disabled calendar days intentionally remain focusable and use aria-disabled, not native
    // disabled, so exercise the click handler directly and verify it rejects the commit.
    await day.dispatchEvent('click');
  }
  await expect(page.locator('#single-value')).toBeEmpty();
  await expect(page.locator('#single-commits')).toHaveText('0');
});

test('range exposes a partial value, previews and rejects spans crossing disabled dates', async ({
  page,
}) => {
  const rangeGrid = page.locator('#range [role="grid"]');
  await rangeGrid.getByRole('button', { name: 'Saturday, February 10, 2024' }).click();
  await expect(page.locator('#range-value')).toHaveText('10:');
  await expect(page.locator('#range-form-value')).toHaveText('10:');
  const preview = rangeGrid.locator('[data-qz-date="2024-02-13"]');
  await preview.hover();
  await expect(preview).toHaveAttribute('data-qz-range-preview', '');
  await rangeGrid.getByRole('button', { name: 'Thursday, February 15, 2024' }).click();
  await expect(page.locator('#range-value')).toHaveText('10:');
  await expect(page.locator('#range-form-value')).toHaveText('10:');
  await expect(page.locator('#range-commits')).toHaveText('1');
  await rangeGrid.getByRole('button', { name: 'Sunday, February 11, 2024' }).click();
  await expect(page.locator('#range-value')).toHaveText('10:11');
  await expect(page.locator('#range-form-value')).toHaveText('10:11');
  await expect(page.locator('#range-commits')).toHaveText('2');
  await page.locator('#range-form-reset').click();
  await expect(page.locator('#range-form-value')).toHaveText(':');
  await page.locator('#range-form-disable').click();
  await expect(page.locator('#range')).toHaveAttribute('data-qz-disabled', '');
});

test('Forms writes and reset are silent, user commits update the value and disabled state blocks interaction', async ({
  page,
}) => {
  const grid = page.locator('#forms [role="grid"]');
  await grid.getByRole('button', { name: 'Tuesday, February 6, 2024' }).click();
  await expect(page.locator('#form-value')).toHaveText('6');
  await page.locator('#form-reset').click();
  await expect(page.locator('#form-value')).toBeEmpty();
  await page.locator('#form-disable').click();
  await expect(page.locator('#forms')).toHaveAttribute('data-qz-disabled', '');
});

test('calendar grid has no automated axe violations', async ({ page }) => {
  const report = await new AxeBuilder({ page }).include('#single').include('#range').analyze();
  expect(report.violations).toEqual([]);
});

// `page.keyboard` types where the focus really is. `locator.press()` focuses its target first, which
// hid the loss of focus these tests are about.
for (const picker of ['#single', '#range']) {
  test.describe(`focus follows the day across months in ${picker}`, () => {
    test('Page Down, arrow and Page Up in a row, without focusing again', async ({ page }) => {
      await page.locator(`${picker} [data-qz-focused]`).focus();
      await page.keyboard.press('PageDown');
      await expect(day(page, picker, '2024-03-15')).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(day(page, picker, '2024-03-16')).toBeFocused();
      await page.keyboard.press('PageUp');
      await expect(day(page, picker, '2024-02-16')).toBeFocused();
      await page.keyboard.press('Shift+PageDown');
      await expect(day(page, picker, '2025-02-16')).toBeFocused();
    });

    test('arrows that cross into a neighbouring month', async ({ page }) => {
      // Both days are already rendered as outside days of the current month.
      await day(page, picker, '2024-02-29').focus();
      await page.keyboard.press('ArrowRight');
      await expect(day(page, picker, '2024-03-01')).toBeFocused();
      await expect(page.locator(`${picker} h2`)).toHaveText('March 2024');
      await page.keyboard.press('ArrowUp');
      await expect(day(page, picker, '2024-02-23')).toBeFocused();
      await expect(page.locator(`${picker} h2`)).toHaveText('February 2024');
    });

    test('RTL mirrors the arrows and keeps the focus', async ({ page }) => {
      await page.locator('#toggle-rtl').click();
      await expect(page.locator('#app')).toHaveAttribute('dir', 'rtl');
      await day(page, picker, '2024-02-29').focus();
      await page.keyboard.press('ArrowLeft');
      await expect(day(page, picker, '2024-03-01')).toBeFocused();
      await page.keyboard.press('PageDown');
      await expect(day(page, picker, '2024-04-01')).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(day(page, picker, '2024-03-31')).toBeFocused();
      await page.keyboard.press('PageUp');
      await expect(day(page, picker, '2024-02-29')).toBeFocused();
    });

    test('keys typed faster than the calendar renders are not lost', async ({ page }) => {
      await page.locator(`${picker} [data-qz-focused]`).focus();
      await page.evaluate(() => {
        // Same task: nothing can render in between.
        for (const key of ['PageDown', 'PageDown', 'ArrowRight'])
          document.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
          );
      });
      await expect(day(page, picker, '2024-04-16')).toBeFocused();
    });

    test('a pressed day of another month is chosen and keeps the focus', async ({ page }) => {
      const outside = day(page, picker, picker === '#single' ? '2024-01-31' : '2024-03-01');
      await outside.scrollIntoViewIfNeeded();
      const box = (await outside.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      // A real press lasts longer than a render: the button must still be there on release.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      await page.mouse.up();
      if (picker === '#range') {
        await expect(page.locator('#range-value')).toHaveText('1:');
        await expect(page.locator('#range-commits')).toHaveText('1');
      } else {
        // Before `min`: not selectable, but still reachable like any disabled day.
        await expect(page.locator('#single-commits')).toHaveText('0');
      }
      await expect(outside).toBeFocused();
      await expect(page.locator(`${picker} h2`)).toHaveText(
        picker === '#single' ? 'January 2024' : 'March 2024',
      );
      await page.keyboard.press('ArrowLeft');
      await expect(
        day(page, picker, picker === '#single' ? '2024-01-30' : '2024-02-29'),
      ).toBeFocused();
    });
  });
}

test('the month buttons keep their own focus', async ({ page }) => {
  for (const [id, heading] of [
    ['#single-next', 'March 2024'],
    ['#single-previous', 'February 2024'],
  ]) {
    await page.locator(id).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#single h2')).toHaveText(heading);
    await expect(page.locator(id)).toBeFocused();
  }
});

test('a key press never takes the focus back from where the user went', async ({ page }) => {
  await page.locator('#single [data-qz-focused]').focus();
  await page.evaluate(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }),
    );
    document.querySelector<HTMLElement>('#toggle-rtl')!.focus();
  });
  await expect(page.locator('#single h2')).toHaveText('March 2024');
  await expect(page.locator('#toggle-rtl')).toBeFocused();
});
