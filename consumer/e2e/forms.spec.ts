import { expect, test } from './fixture';
import { axe, boot, expectHealthy } from './helpers';

test.describe('forms (hydrated)', () => {
  test('invalid submit shows linked, announced errors; fixing them submits; reset clears', async ({
    page,
  }) => {
    const health = await boot(page, '/forms');
    const email = page.getByLabel('Email');
    await expect(email).toHaveAttribute('aria-describedby', 'email-field-hint');

    // Untouched required fields are not flagged invalid before the user attempts them (ARIA).
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    // The polite summary region exists (empty) before submit, so its change is announced.
    await expect(page.getByTestId('status')).toHaveAttribute('role', 'status');
    await expect(page.getByTestId('status')).toHaveText('');

    // Keyboard submit (manual scenario 6): focus stays on the button; nothing moves it.
    const submit = page.getByRole('button', { name: 'Submit' });
    await submit.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('status')).toHaveText('Please fix 2 errors');
    // Inline errors are associated, not assertive: no per-field alert competing with the summary.
    await expect(page.locator('#email-field-error')).not.toHaveAttribute('role', 'alert');
    await expect(page.locator('form [role="alert"]')).toHaveCount(0);
    await expect(submit).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAttribute('aria-describedby', 'email-field-hint email-field-error');
    // Native textarea gets the same wiring: labelled, described by its error, marked invalid.
    const message = page.getByLabel('Message');
    await expect(message).toHaveAttribute('aria-invalid', 'true');
    await expect(message).toHaveAttribute('aria-describedby', 'message-field-error');
    await axe(page, 'form'); // validation errors state

    await email.fill('a@b.co');
    await page.getByLabel('Message').fill('hello world');
    await expect(page.locator('#email-field-error')).toHaveCount(0);
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByTestId('status')).toHaveText('Submitted');

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(email).toHaveValue('');
    await expect(page.getByTestId('status')).toHaveText('');
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAttribute('aria-describedby', 'email-field-hint');
    await expectHealthy(page, health);
  });

  test('checkbox and switch toggle from the keyboard with correct state', async ({ page }) => {
    await boot(page, '/forms');
    const terms = page.getByTestId('terms');
    await terms.focus();
    await page.keyboard.press('Space');
    await expect(terms).toHaveAttribute('aria-checked', 'true');
    const notify = page.getByTestId('notify');
    await notify.focus();
    await page.keyboard.press('Space');
    await expect(notify).toHaveAttribute('aria-checked', 'false');
  });

  test('radio group: roving arrows move the selection; one tab stop', async ({ page }) => {
    await boot(page, '/forms');
    const group = page.getByRole('radiogroup', { name: 'Plan' });
    await group.getByRole('radio', { name: 'Free' }).focus();
    await page.keyboard.press('Space');
    await expect(group.getByRole('radio', { name: 'Free' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.keyboard.press('ArrowDown');
    await expect(group.getByRole('radio', { name: 'Pro' })).toBeFocused();
    await expect(group.getByRole('radio', { name: 'Pro' })).toHaveAttribute('aria-checked', 'true');
    await expect(group.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  });

  test('select opens, picks a value with the keyboard and closes', async ({ page }) => {
    await boot(page, '/forms');
    const trigger = page.getByRole('button', { name: /^Fruit/ });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(page.getByRole('option').first()).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Pear' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(trigger).toHaveText('pear');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: 'Pear', selected: true })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('option', { name: 'Apple' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveText('pear');
  });

  test('combobox filters and commits an option', async ({ page }) => {
    await boot(page, '/forms');
    const city = page.getByRole('combobox', { name: 'City' });
    await city.click();
    await city.fill('Pra');
    await expect(page.getByRole('option')).toHaveCount(1);
    await page.getByRole('option', { name: 'Prague' }).click();
    await expect(city).toHaveValue('Prague');
  });

  for (const delay of [300, 500, 700]) {
    test(`combobox status at ${delay} ms: 2, 1 and 0 results each reach the region once`, async ({
      page,
    }) => {
      await boot(page, `/forms?statusDelay=${delay}`);
      const city = page.getByRole('combobox', { name: 'City' });
      const status = page.getByTestId('city-status');
      await status.evaluate((region) => {
        const texts: string[] = [];
        (window as unknown as { __cityStatus: string[] }).__cityStatus = texts;
        new MutationObserver(() => {
          const text = region.textContent?.replace(/\s+/g, ' ').trim() ?? '';
          if (text !== (texts.at(-1) ?? '')) texts.push(text);
        }).observe(region, { childList: true, subtree: true, characterData: true });
      });

      await city.click();
      await page.keyboard.type('P');
      await expect(status).toHaveText('2 cities available');
      await page.keyboard.type('ra');
      await expect(status).toHaveText('1 city available');
      await page.keyboard.type('zz');
      await expect(status).toHaveText('No cities found');
      expect(
        await page.evaluate(() => (window as unknown as { __cityStatus: string[] }).__cityStatus),
      ).toEqual(['2 cities available', '1 city available', 'No cities found']);
    });
  }

  test('combobox result count: one settled, polite status update; focus and active option stay', async ({
    page,
  }) => {
    await boot(page, '/forms');
    const city = page.getByRole('combobox', { name: 'City' });
    const status = page.getByTestId('city-status');
    // The region is server-rendered, empty, outside the listbox and polite + atomic.
    await expect(status).toHaveAttribute('role', 'status');
    await expect(status).toHaveAttribute('aria-atomic', 'true');
    await expect(status).toHaveText('');

    // Record every distinct text the region shows (what a live region would expose).
    await status.evaluate((region) => {
      const texts: string[] = [];
      (window as unknown as { __cityStatus: string[] }).__cityStatus = texts;
      new MutationObserver(() => {
        const text = region.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        if (text !== (texts.at(-1) ?? '')) texts.push(text);
      }).observe(region, { childList: true, subtree: true, characterData: true });
    });

    await city.click();
    await page.keyboard.type('Pr', { delay: 20 }); // rapid typing: Paris, Prague -> Prague
    await expect(status).toHaveText('1 city available');
    await page.keyboard.press('Backspace'); // "P": Paris, Prague
    await expect(status).toHaveText('2 cities available');
    await page.keyboard.press('ArrowDown');
    // Auto-retrying: aria-activedescendant updates on the next (zoneless) render.
    const second = await page.getByRole('option').nth(1).getAttribute('id');
    await expect(city).toHaveAttribute('aria-activedescendant', second!);
    await page.keyboard.type('zz');
    await expect(status).toHaveText('No cities found');
    await expect(city).toBeFocused();
    expect(
      await page.evaluate(() => (window as unknown as { __cityStatus: string[] }).__cityStatus),
    ).toEqual(['1 city available', '2 cities available', 'No cities found']);
    await expect(page.getByRole('listbox')).not.toHaveAttribute('aria-live');

    await page.keyboard.press('Escape');
    await expect(status).toHaveText('');
    await expect(city).toBeFocused();
  });

  test('input OTP: typing, backspace, pattern filtering, paste and completion', async ({
    page,
  }) => {
    await boot(page, '/forms');
    const otp = page.getByLabel('One-time code');
    await otp.click();
    await page.keyboard.type('12a3');
    await expect(otp).toHaveValue('123');
    await page.keyboard.press('Backspace');
    await expect(otp).toHaveValue('12');
    await otp.fill('');
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('.qz-otp-input')!;
      input.focus();
      const data = new DataTransfer();
      data.setData('text', '98-76 54');
      // Firefox ignores the `clipboardData` init option, so define it on the event itself.
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      input.dispatchEvent(event);
    });
    await expect(otp).toHaveValue('987654');
    await expect(page.getByTestId('otp-done')).toHaveText('987654');
    await axe(page, '.otp');
  });

  test('file upload: native picker input accepts files and reports the count', async ({ page }) => {
    await boot(page, '/forms');
    await page.getByLabel('Attachments').setInputFiles([
      { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') },
      { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('b') },
    ]);
    await expect(page.getByTestId('file-count')).toHaveText('2');
    // keyboard path: the Browse button is a real button reachable by Tab/Enter
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Browse files' }).focus();
    await page.keyboard.press('Enter');
    await (
      await chooser
    ).setFiles([{ name: 'c.txt', mimeType: 'text/plain', buffer: Buffer.from('c') }]);
    await expect(page.getByTestId('file-count')).toHaveText('1');
  });

  test('accessibility: initial form page has no axe violations', async ({ page }) => {
    await boot(page, '/forms');
    await axe(page);
  });
});
