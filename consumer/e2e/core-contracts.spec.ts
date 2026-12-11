import { expect, test } from './fixture';
import type { Locator, Page } from '@playwright/test';
import { axe, boot, expectHealthy } from './helpers';

/**
 * Core foundation composed through the installed packages (0.29). WebKit follows macOS and skips
 * non-text controls on plain Tab, so sequential navigation uses Alt+Tab there.
 */

const tabKey = (browserName: string, shift = false) =>
  `${shift ? 'Shift+' : ''}${browserName === 'webkit' ? 'Alt+' : ''}Tab`;

// WebKit does not focus buttons on click; open from the keyboard so restoration is meaningful.
async function activate(page: Page, target: Locator) {
  await target.focus();
  await page.keyboard.press('Enter');
}

const bodyStyle = (page: Page) => page.evaluate(() => document.body.getAttribute('style'));
const inertCount = (page: Page) => page.locator('[inert]').count();
const focusInside = (page: Page, testId: string) =>
  page.evaluate((id) => !!document.activeElement?.closest(`[data-testid="${id}"]`), testId);
const portalNodes = (page: Page) =>
  page.evaluate(() => document.querySelectorAll('[data-qz-overlay-container] *').length);

async function expectNoResidue(page: Page, style: string | null) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => portalNodes(page)).toBe(0);
  expect(await inertCount(page), 'inert background').toBe(0);
  expect(await bodyStyle(page), 'body style').toBe(style);
}

test.describe('nested layer composition', () => {
  test('Escape closes only the top layer and focus returns one level at a time', async ({
    page,
  }) => {
    const health = await boot(page, '/core-contracts');
    const style = await bodyStyle(page);
    const opener = page.getByTestId('open-layers');
    await activate(page, opener);
    const dialog = page.getByTestId('layers-dialog');
    await expect(dialog).toBeVisible();

    const select = page.getByRole('listbox').filter({ hasText: 'Pear' });
    // `focused` is where each popup moves focus (a popover keeps it on the trigger by default).
    for (const [trigger, layer, focused] of [
      ['layer-popover-trigger', page.getByTestId('layer-popover'), null],
      [
        'layer-menu-trigger',
        page.getByTestId('layer-menu'),
        page.getByRole('menuitem', { name: 'One' }),
      ],
      ['layer-select-trigger', select, page.getByRole('option', { name: 'Apple' })],
    ] as const) {
      await activate(page, page.getByTestId(trigger));
      await expect(layer).toBeVisible();
      if (focused) await expect(focused).toBeFocused();
      await axe(page, '[data-qz-overlay-container]');
      await page.keyboard.press('Escape');
      await expect(layer).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await expect(page.getByTestId(trigger)).toBeFocused();
      expect(await bodyStyle(page)).toContain('overflow: hidden');
    }

    await page.getByTestId('layer-tooltip').focus();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(dialog).toBeVisible();

    await activate(page, page.getByTestId('open-nested'));
    await expect(page.getByTestId('nested-dialog')).toBeVisible();
    await axe(page, '[data-testid="nested-dialog"]');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('nested-dialog')).toHaveCount(0);
    await expect(page.getByTestId('open-nested')).toBeFocused();
    expect(await bodyStyle(page), 'lock held by the outer dialog').toContain('overflow: hidden');

    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await expectNoResidue(page, style);
    await expectHealthy(page, health);
  });

  test('an outside pointer dismisses only the popup above a dialog', async ({ page }) => {
    await boot(page, '/core-contracts');
    await activate(page, page.getByTestId('open-layers'));
    await activate(page, page.getByTestId('layer-menu-trigger'));
    await expect(page.getByTestId('layer-menu')).toBeVisible();
    await page.getByRole('heading', { name: 'Layered dialog' }).click();
    await expect(page.getByTestId('layer-menu')).toHaveCount(0);
    await expect(page.getByTestId('layers-dialog')).toBeVisible();
  });

  test('navigating away with a layer stack open releases everything', async ({ page }) => {
    const health = await boot(page, '/core-contracts');
    const style = await bodyStyle(page);
    for (let cycle = 0; cycle < 3; cycle++) {
      await activate(page, page.getByTestId('open-layers'));
      await expect(page.getByTestId('layers-dialog')).toBeVisible();
      await activate(page, page.getByTestId('layer-popover-trigger'));
      await expect(page.getByTestId('layer-popover')).toBeVisible();
      await page.keyboard.press('Escape');
      await activate(page, page.getByTestId('leave-route'));
      await expect(page.getByRole('heading', { name: 'Forms' })).toBeVisible();
      await expectNoResidue(page, style);
      await page.goBack();
      await expect(page.getByRole('heading', { name: 'Core contracts' })).toBeVisible();
    }
    await expectHealthy(page, health);
  });

  test('rapid open and close leaves no layer, lock or portal behind', async ({ page }) => {
    const health = await boot(page, '/core-contracts');
    const style = await bodyStyle(page);
    await page.getByTestId('open-layers').focus();
    for (let cycle = 0; cycle < 10; cycle++) {
      await page.keyboard.press('Enter');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('open-layers')).toBeFocused();
    }
    await expectNoResidue(page, style);
    await expectHealthy(page, health);
  });

  for (const [name, declaration] of [
    ['a single-axis declaration', 'overflow-x: hidden;'],
    ['an !important declaration', 'overflow: auto !important;'],
    ['scrollbar compensation', 'padding-right: 15px;'],
  ]) {
    test(`scroll lock restores ${name} on the body exactly`, async ({ page }) => {
      await boot(page, '/core-contracts');
      await page.evaluate((css) => document.body.setAttribute('style', css), declaration);
      const original = await page.evaluate(() => document.body.style.cssText);
      await activate(page, page.getByTestId('open-layers'));
      await activate(page, page.getByTestId('open-nested'));
      await expect
        .poll(() => page.evaluate(() => getComputedStyle(document.body).overflowY))
        .toBe('hidden');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await page.evaluate(() => document.body.style.cssText)).toBe(original);
    });
  }
});

test.describe('sequential focus inside a modal', () => {
  test('Tab wraps from a checked radio group at the end of the dialog', async ({
    page,
    browserName,
  }) => {
    await boot(page, '/core-contracts');
    await activate(page, page.getByTestId('open-layers'));
    await page.getByTestId('size-s').focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(page.getByTestId('layer-popover-trigger')).toBeFocused();
    await page.keyboard.press(tabKey(browserName, true));
    await expect(page.getByTestId('size-s')).toBeFocused();
  });

  test('Tab wraps from the summary of a closed details at the end of the dialog', async ({
    page,
    browserName,
  }) => {
    await boot(page, '/core-contracts');
    await activate(page, page.getByTestId('open-details'));
    await page.getByTestId('more').focus();
    await page.keyboard.press(tabKey(browserName));
    expect(await focusInside(page, 'layers-dialog')).toBe(true);
    await expect(page.getByTestId('layer-popover-trigger')).toBeFocused();
  });
});

test.describe('overlay geometry and independent instances', () => {
  const gap = async (anchor: Locator, surface: Locator) => {
    const a = (await anchor.boundingBox())!;
    const s = (await surface.boundingBox())!;
    return { x: Math.round(s.x - a.x), y: Math.round(s.y - (a.y + a.height)) };
  };

  test('follows nested scrolling, or closes on it, per overlay', async ({ page }) => {
    await boot(page, '/core-contracts');
    const trigger = page.getByTestId('follow-trigger');
    await trigger.click();
    const surface = page.getByTestId('follow');
    await expect(surface).toBeVisible();
    await expect.poll(async () => (await gap(trigger, surface)).y).toBe(4);
    await page.getByTestId('scroller').evaluate((el) => (el.scrollTop = 20));
    await expect.poll(async () => (await gap(trigger, surface)).y).toBe(4);
    await trigger.click();
    await expect(surface).toHaveCount(0);

    await page.getByTestId('scroll-dismiss-trigger').click();
    await expect(page.getByTestId('dismissed')).toBeVisible();
    // The overlay arms scroll dismissal on its first frame; scroll again until it has.
    let top = 20;
    await expect(async () => {
      await page.getByTestId('scroller').evaluate((el, next) => (el.scrollTop = next), ++top);
      await expect(page.getByTestId('dismissed')).toHaveCount(0, { timeout: 250 });
    }).toPass();
  });

  test('setAnchor moves size tracking to the new anchor; removing an anchor closes', async ({
    page,
  }) => {
    // This case isolates resize tracking from viewport collision and scrolling into view.
    await page.setViewportSize({ width: 1280, height: 1100 });
    await boot(page, '/core-contracts');
    await page.getByTestId('open-anchored').click();
    const surface = page.getByTestId('anchored');
    const second = page.getByTestId('second-anchor');
    await expect.poll(async () => (await gap(page.getByTestId('first-anchor'), surface)).x).toBe(0);

    await page.getByTestId('move-anchor').click();
    await expect.poll(async () => (await gap(second, surface)).x).toBe(0);
    // Only a size change of the new anchor: no scroll and no window resize.
    await second.evaluate((el) => (el.style.paddingBottom = '40px'));
    await expect.poll(async () => (await gap(second, surface)).y).toBe(4);

    await page.getByTestId('open-anchored').click();
    await expect(surface).toBeVisible();
    await page.getByTestId('remove-anchor').click();
    await expect(surface).toHaveCount(0);
  });

  test('viewport consumers update together on width and height changes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await boot(page, '/core-contracts');
    const probes = [page.getByTestId('viewport-a'), page.getByTestId('viewport-b')];
    for (const probe of probes) await expect(probe).toHaveText('1280:true');
    await page.setViewportSize({ width: 600, height: 800 });
    for (const probe of probes) await expect(probe).toHaveText('600:false');
    await expect(probes[0].locator('output')).toHaveClass(/qz-mobile/);
  });

  test('direction follows explicit refresh and anchored placement mirrors', async ({ page }) => {
    await boot(page, '/core-contracts');
    await expect(page.getByTestId('direction')).toHaveText('ltr');
    await page.getByRole('button', { name: 'Toggle document direction' }).click();
    await expect(page.getByTestId('direction')).toHaveText('rtl');
    const anchor = page.getByTestId('first-anchor');
    await page.getByTestId('open-anchored').click();
    const surface = page.getByTestId('anchored');
    await expect
      .poll(async () => {
        const a = (await anchor.boundingBox())!;
        const s = (await surface.boundingBox())!;
        return Math.round(s.x + s.width - (a.x + a.width));
      })
      .toBe(0);
  });

  test('two collections keep separate state across removal and reordering', async ({ page }) => {
    const health = await boot(page, '/core-contracts');
    const dynamic = page.getByTestId('dynamic');
    const independent = page.getByTestId('independent');
    await independent.getByRole('option', { name: 'Two' }).click();
    await dynamic.getByRole('option', { name: 'Bravo' }).click();

    const activeText = () =>
      dynamic.evaluate((el) => {
        const id = el.getAttribute('aria-activedescendant');
        return id ? (document.getElementById(id)?.textContent?.trim() ?? 'dangling') : null;
      });
    // Removing the active (and selected) option recovers to its next neighbour.
    await page.getByRole('button', { name: 'Remove Bravo' }).click();
    await expect(dynamic.getByRole('option')).toHaveCount(2);
    await expect.poll(activeText).toBe('Charlie');

    // A keyed reorder moves DOM nodes only; navigation must follow the rendered order.
    await page.getByRole('button', { name: 'Reverse items' }).click();
    await expect(dynamic.getByRole('option').first()).toHaveText('Charlie');
    await dynamic.focus();
    await page.keyboard.press('End');
    await expect.poll(activeText).toBe('Alpha');
    await page.keyboard.press('Home');
    await expect.poll(activeText).toBe('Charlie');
    await page.keyboard.press('ArrowDown');
    await expect.poll(activeText).toBe('Alpha');
    await expect(independent.getByRole('option', { name: 'Two' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectHealthy(page, health);
  });

  test('splitters are independent, mirror in RTL and share keyboard and pointer limits', async ({
    page,
  }) => {
    await boot(page, '/core-contracts');
    const ltr = page.getByTestId('split-ltr');
    const rtl = page.getByTestId('split-rtl');
    await ltr.focus();
    await page.keyboard.press('End');
    await expect(ltr).toHaveAttribute('aria-valuenow', '80');
    await expect(rtl).toHaveAttribute('aria-valuenow', '50');
    await rtl.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(rtl).toHaveAttribute('aria-valuenow', '51');

    await rtl.scrollIntoViewIfNeeded();
    const box = (await rtl.boundingBox())!;
    await page.mouse.move(box.x + 4, box.y + box.height / 2);
    await page.mouse.down();
    // Far past the limit, but still inside the viewport.
    await page.mouse.move(2, box.y + box.height / 2);
    await expect(rtl).toHaveAttribute('aria-valuenow', '80');
    // Window blur mid-drag, then release outside the handle: nothing stays stuck.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.mouse.up();
    await expect(rtl).not.toHaveAttribute('data-qz-resizing');
    await page.mouse.move(box.x + 100, box.y + box.height / 2);
    await expect(rtl).toHaveAttribute('aria-valuenow', '80');
  });

  test('disabling a splitter mid-drag ends the drag for good', async ({ page }) => {
    await boot(page, '/core-contracts');
    const handle = page.getByTestId('split-ltr');
    await handle.scrollIntoViewIfNeeded();
    const box = (await handle.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 4, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 24, y);
    await expect(handle).toHaveAttribute('data-qz-resizing', '');
    const before = await handle.getAttribute('aria-valuenow');

    await page.keyboard.press('F8');
    await expect(handle).toHaveAttribute('aria-disabled', 'true');
    await page.mouse.move(box.x + 60, y);
    await page.keyboard.press('F8');
    await expect(handle).not.toHaveAttribute('aria-disabled');
    await page.mouse.move(box.x + 80, y);
    await expect(handle).toHaveAttribute('aria-valuenow', before!);
    await page.mouse.up();
  });

  test('qzOverlayTrigger leaves popup semantics to the consumer', async ({ page }) => {
    const health = await boot(page, '/core-contracts');
    const plain = page.getByTestId('plain-trigger');
    const supplied = page.getByTestId('dialog-popup-trigger');
    await expect(plain).not.toHaveAttribute('aria-haspopup');
    await expect(plain).not.toHaveAttribute('aria-controls');
    await expect(supplied).toHaveAttribute('aria-haspopup', 'dialog');
    await axe(page, '[data-testid="plain-trigger"]');
    await axe(page, '[data-testid="dialog-popup-trigger"]');

    // Non-native host: Enter and Space each toggle once. Native button: one toggle per key.
    for (const [trigger, popup] of [
      [plain, page.getByTestId('plain-popup')],
      [supplied, page.getByTestId('dialog-popup')],
    ] as const) {
      await trigger.focus();
      for (const key of ['Enter', 'Space']) {
        await page.keyboard.press(key);
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await expect(popup).toBeVisible();
        await page.keyboard.press(key);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect(popup).toHaveCount(0);
      }
      await page.keyboard.press('Enter');
      await expect(popup).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    }
    await expect(plain).not.toHaveAttribute('aria-haspopup');
    await expect(supplied).toHaveAttribute('aria-haspopup', 'dialog');
    await expectHealthy(page, health);
  });

  test('a splitter leaves modified keys to the application', async ({ page }) => {
    await boot(page, '/core-contracts');
    for (const id of ['split-ltr', 'split-rtl']) {
      const handle = page.getByTestId(id);
      await handle.focus();
      // Synthetic keydown: real browser shortcuts (Alt+Left) would navigate away.
      const consumed = await handle.evaluate((el) => {
        const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
        const taken: string[] = [];
        for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
          for (const key of keys) {
            const init = { key, [modifier]: true, bubbles: true, cancelable: true };
            if (!el.dispatchEvent(new KeyboardEvent('keydown', init)))
              taken.push(`${modifier}+${key}`);
          }
        }
        return taken;
      });
      expect(consumed).toEqual([]);
      await expect(handle).toHaveAttribute('aria-valuenow', '50');
      await expect(handle).not.toHaveAttribute('data-qz-resizing');
      // A real modified press, one with no browser-level shortcut to leave the page.
      await page.keyboard.press('Shift+End');
      await expect(handle).toHaveAttribute('aria-valuenow', '50');
      await page.keyboard.press('End');
      await expect(handle).toHaveAttribute('aria-valuenow', '80');
    }
  });

  test('overlays created after hydration use stable ids and a single portal', async ({ page }) => {
    const health = await boot(page, '/core-contracts');
    await activate(page, page.getByTestId('open-layers'));
    await expect(page.getByTestId('layers-dialog')).toBeVisible();
    await activate(page, page.getByTestId('layer-menu-trigger'));
    await expect(page.getByTestId('layer-menu')).toBeVisible();
    expect(await page.locator('[data-qz-overlay-container]').count()).toBe(1);
    await expectHealthy(page, health);
  });
});
