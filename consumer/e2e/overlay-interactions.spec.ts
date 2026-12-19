import type { Page } from '@playwright/test';
import { expect, test } from './fixture';
import { axe, boot, expectHealthy } from './helpers';

// 0.40 native overlay interactions, verified against the installed package tarballs in two
// engines. Delays are driven by Playwright's clock (no sleeps): the page's timers only advance
// when the test says so, so "not yet" and "now" are exact.

const frozen = new WeakSet<Page>();

/** Freezes the page's timers, then lets the test advance them (and animation frames) exactly. */
async function freezeClock(page: Page): Promise<void> {
  const now = await page.evaluate(() => Date.now());
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1_000);
  frozen.add(page);
}

/**
 * Zoneless Angular schedules change detection on a timer/frame race. With a frozen clock that
 * callback only runs when the clock does, so templates and host bindings (`aria-expanded`) lag
 * until it is flushed. One millisecond of fake time is enough; every window below leaves a margin
 * of tens of milliseconds around each configured delay, so these flushes never decide a boundary.
 */
async function flush(page: Page): Promise<void> {
  if (frozen.has(page)) await page.clock.runFor(1);
}

/** Advances the frozen clock by `ms`, then lets change detection catch up. */
async function advance(page: Page, ms: number): Promise<void> {
  await page.clock.runFor(ms);
  await flush(page);
}

test.describe('native overlay interactions (installed packages, hydrated)', () => {
  test('Popover: showDelay / hideDelay, controlled state, and a pending open that Escape cancels', async ({
    page,
  }) => {
    const health = await boot(page, '/overlay-interactions');
    await freezeClock(page);
    const trigger = page.getByTestId('popover-trigger');
    const body = page.getByTestId('popover-body');

    await trigger.click();

    await flush(page);
    await advance(page, 130);
    await expect(body).toHaveCount(0);
    await expect(page.getByTestId('popover-state')).toHaveText('closed');
    await advance(page, 40);
    await expect(body).toBeVisible();
    await expect(page.getByTestId('popover-state')).toHaveText('open');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('popover-events')).toHaveText('1');

    await trigger.click();

    await flush(page);
    await advance(page, 60);
    await expect(body).toBeVisible();
    await advance(page, 60);
    await expect(body).toHaveCount(0);
    await expect(page.getByTestId('popover-state')).toHaveText('closed');

    // Escape during the delay cancels the pending open for good.
    await trigger.click();
    await flush(page);
    await advance(page, 60);
    await page.keyboard.press('Escape');
    await flush(page);
    await advance(page, 1_000);
    await expect(body).toHaveCount(0);
    await expect(page.getByTestId('popover-events')).toHaveText('1');

    // Programmatic (controlled) open is immediate, ignoring showDelay.
    await page.getByTestId('popover-programmatic').click();
    await flush(page);
    await expect(body).toBeVisible();
    await expect(page.getByTestId('popover-state')).toHaveText('open');
    await expectHealthy(page, health);
  });

  test('click Menu keeps its pre-0.20 behaviour: opens on click, focuses an item, toggles', async ({
    page,
  }) => {
    await boot(page, '/overlay-interactions');
    const trigger = page.getByTestId('click-trigger');
    const panel = page.getByTestId('click-panel');
    await trigger.hover();
    await flush(page);
    await expect(panel).toHaveCount(0);
    await trigger.click();
    await flush(page);
    await expect(panel).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Click one' })).toBeFocused();
    await trigger.click();
    await flush(page);
    await expect(panel).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('hover Menu: delay, no focus theft, trigger-to-panel transit, nested submenu, and close', async ({
    page,
  }) => {
    const health = await boot(page, '/overlay-interactions');
    await freezeClock(page);
    const unrelated = page.getByTestId('unrelated');
    const trigger = page.getByTestId('hover-trigger');
    const panel = page.getByTestId('hover-panel');
    await unrelated.focus();
    await flush(page);

    await trigger.hover();

    await flush(page);
    await advance(page, 90);
    await expect(panel).toHaveCount(0);
    await advance(page, 40);
    await expect(panel).toBeVisible();
    await expect(unrelated).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    // Across the gap into the portaled panel: still open long after hideDelay + grace.
    await page.getByRole('menuitem', { name: 'Hover one' }).hover({ steps: 8 });
    await flush(page);
    await advance(page, 2_000);
    await expect(panel).toBeVisible();

    // Nested submenu, then the pointer rests inside it.
    await page.getByRole('menuitem', { name: 'Hover more' }).hover();
    await flush(page);
    await advance(page, 160);
    const sub = page.getByTestId('hover-sub-panel');
    await expect(sub).toBeVisible();
    await page.getByRole('menuitem', { name: 'Hover deep' }).hover({ steps: 8 });
    await flush(page);
    await advance(page, 2_000);
    await expect(panel).toBeVisible();
    await expect(sub).toBeVisible();

    // Leaving everything closes the tree once, after the delay.
    await unrelated.hover();
    await flush(page);
    await advance(page, 70);
    await expect(panel).toBeVisible();
    await advance(page, 200);
    await expect(panel).toHaveCount(0);
    await expect(sub).toHaveCount(0);
    await expect(page.getByTestId('hover-counts')).toHaveText('1/1');
    await expect(unrelated).toBeFocused();
    await expectHealthy(page, health);
  });

  test('hover Menu stays keyboard accessible: ArrowDown enters, Escape returns, Escape does not reopen', async ({
    page,
  }) => {
    await boot(page, '/overlay-interactions');
    await freezeClock(page);
    const trigger = page.getByTestId('hover-trigger');
    await trigger.focus();
    await flush(page);
    await page.keyboard.press('ArrowDown');
    await flush(page);
    await expect(page.getByRole('menuitem', { name: 'Hover one' })).toBeFocused();
    await page.keyboard.press('Escape');
    await flush(page);
    await expect(page.getByTestId('hover-panel')).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Enter (a keyboard click) opens even though hover is the only configured mode; like every
    // click it follows showDelay.
    await page.keyboard.press('Enter');
    await advance(page, 160);
    await expect(page.getByRole('menuitem', { name: 'Hover one' })).toBeFocused();
    await page.keyboard.press('Enter');
    await flush(page);
    await expect(page.getByTestId('choice')).toHaveText('hover-one');
    await expect(page.getByTestId('hover-panel')).toHaveCount(0);

    // Pointer resting on the trigger after Escape does not reopen it.
    await trigger.hover();
    await flush(page);
    await advance(page, 160);
    await expect(page.getByTestId('hover-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await flush(page);
    await expect(page.getByTestId('hover-panel')).toHaveCount(0);
    await advance(page, 2_000);
    await expect(page.getByTestId('hover-panel')).toHaveCount(0);
  });

  test('combined click + hover + focus: focus opens, Escape closes without reopening, click confirms', async ({
    page,
  }) => {
    await boot(page, '/overlay-interactions');
    await freezeClock(page);
    const trigger = page.getByTestId('combo-trigger');
    const panel = page.getByTestId('combo-panel');

    await trigger.focus();

    await flush(page);
    await advance(page, 120);
    await expect(panel).toBeVisible();
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Escape');
    await flush(page);
    await expect(panel).toHaveCount(0);
    await advance(page, 2_000);
    await expect(panel).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // A mouse click then opens it (confirmed: the pointer leaving no longer closes it).
    await trigger.click();
    await flush(page);
    await advance(page, 120);
    await expect(panel).toBeVisible();
    await page.getByTestId('unrelated').hover();
    await flush(page);
    await advance(page, 2_000);
    await expect(panel).toBeVisible();
    await page.getByRole('menuitem', { name: 'Combined one' }).click();
    await flush(page);
    await expect(page.getByTestId('choice')).toHaveText('combo-one');
    await expect(panel).toHaveCount(0);
  });

  test('programmatic activation is immediate and a pending hover open is superseded by it', async ({
    page,
  }) => {
    await boot(page, '/overlay-interactions');
    await freezeClock(page);
    const trigger = page.getByTestId('programmatic-trigger');
    const panel = page.getByTestId('programmatic-panel');
    await trigger.hover();
    await flush(page); // showDelay 400
    await advance(page, 100);
    await page.getByTestId('programmatic-open').click();
    await flush(page);
    await expect(panel).toBeVisible();
    await page.getByTestId('programmatic-close').click();
    await flush(page);
    await expect(panel).toHaveCount(0);
    await advance(page, 2_000);
    await expect(panel).toHaveCount(0);
  });

  test('inside a modal Dialog: hover/focus Menu and delayed Popover work and leave the dialog open', async ({
    page,
  }) => {
    const health = await boot(page, '/overlay-interactions');
    await page.getByTestId('open-dialog').click();
    await flush(page);
    await expect(page.getByTestId('dialog-body')).toBeVisible();
    await freezeClock(page);

    const menuTrigger = page.getByTestId('dialog-menu-trigger');
    await menuTrigger.hover();
    await flush(page);
    await advance(page, 100);
    const panel = page.getByTestId('dialog-menu-panel');
    await expect(panel).toBeVisible();
    await page.getByRole('menuitem', { name: 'Dialog one' }).click();
    await flush(page);
    await expect(page.getByTestId('choice')).toHaveText('dialog-one');
    await expect(panel).toHaveCount(0);
    await expect(page.getByTestId('dialog-body')).toBeVisible();

    await page.getByTestId('dialog-popover-trigger').click();

    await flush(page);
    await advance(page, 20);
    await expect(page.getByTestId('dialog-popover-body')).toHaveCount(0);
    await advance(page, 60);
    await expect(page.getByTestId('dialog-popover-body')).toBeVisible();
    await expect(page.getByTestId('dialog-body')).toBeVisible();
    await expectHealthy(page, health);
  });

  test('leaving the route with a pending delay and an open hover menu leaves nothing behind', async ({
    page,
  }) => {
    await boot(page, '/overlay-interactions');
    await freezeClock(page);
    await page.getByTestId('hover-trigger').hover();
    await flush(page);
    await advance(page, 160);
    await expect(page.getByTestId('hover-panel')).toBeVisible();
    await page.getByTestId('popover-trigger').click();
    await flush(page); // pending open
    await page.evaluate(() => {
      history.pushState({}, '', '/forms');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await advance(page, 50); // the router and the lazy route chunk need a few frames
    await expect(page.locator('h1').first()).not.toHaveText('Overlay interactions');
    await expect(page.locator('[data-qz-overlay-container] [role="menu"]')).toHaveCount(0);
    await advance(page, 2_000);
    await expect(page.getByTestId('popover-body')).toHaveCount(0);
  });

  test('has no axe violations with the hover menu open', async ({ page }) => {
    await boot(page, '/overlay-interactions');
    await page.getByTestId('hover-trigger').hover();
    await expect(page.getByTestId('hover-panel')).toBeVisible();
    await axe(page);
  });
});
