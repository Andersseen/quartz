import { expect, test, type Request } from './support/test';
import { waitForHydration } from './support/readiness';

test('a late Inter response does not move the catalogue link or swallow a click', async ({
  page,
}) => {
  // Unlike gotoReady, this deliberately interacts while the font is still loading. Use the actual
  // production stylesheet and font, not a mock @font-face that could hide a regression.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let markRequested!: (request: Request) => void;
  const requested = new Promise<Request>((resolve) => (markRequested = resolve));
  let markAttempted!: () => void;
  const attempted = new Promise<void>((resolve) => (markAttempted = resolve));
  await page.route('**/fonts/InterVariable.woff2', async (route) => {
    markRequested(route.request());
    await held;
    // Simulate a genuinely late font, past the optional display block period. This is a network
    // condition under test, not a sleep used to wait for the UI to become ready.
    await new Promise((resolve) => setTimeout(resolve, 250));
    try {
      await route.continue();
    } catch (error) {
      // An optional font may already have been abandoned by the browser.
      if (!route.request().failure()) throw error;
    } finally {
      markAttempted();
    }
  });

  try {
    await page.goto('/components?layer=core', { waitUntil: 'domcontentloaded' });
    await waitForHydration(page);
    const card = page.locator('[data-entry="/docs/core/focus"]');
    const link = card.locator('h3 a');
    await link.click({ trial: true });
    // The intercepted request, not FontFaceSet.status, proves the network is deliberately held.
    // WebKit can already mark the optional font as settled before hydration finishes.
    const fontRequest = await requested;
    const before = (await card.boundingBox())!;
    const linkBefore = (await link.boundingBox())!;
    await page.mouse.move(
      linkBefore.x + linkBefore.width / 2,
      linkBefore.y + linkBefore.height / 2,
    );
    await page.mouse.down();

    // Deliver the real font during the click, then let its layout effects reach the screen.
    const response = fontRequest.response();
    release();
    await attempted;
    const received = await response;
    if (received) {
      expect(received.ok()).toBe(true);
    } else {
      expect(fontRequest.failure()).not.toBeNull();
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    });
    const inter = await page.evaluate(() =>
      [...document.fonts]
        .filter((font) => font.family.replace(/['"]/g, '') === 'Inter')
        .map((font) => font.display),
    );
    // CSS Fonts 4 permits browsers to discard an optional font that misses the initial
    // rendering window. Firefox reports this as "error" even when the preload gets HTTP 200.
    // https://www.w3.org/TR/css-fonts-4/#font-display-desc
    expect.soft(inter).toContain('optional');
    const after = (await card.boundingBox())!;
    const linkAfter = (await link.boundingBox())!;
    // The link's stretched pseudo-element covers the card. Assert that clickable region, not
    // the inline text's glyph metrics, and that the link itself stays in the same position.
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect.soft(Math.abs(after[key] - before[key]), `card ${key} changed`).toBeLessThanOrEqual(1);
    }
    for (const key of ['x', 'y'] as const) {
      expect
        .soft(Math.abs(linkAfter[key] - linkBefore[key]), `link ${key} changed`)
        .toBeLessThanOrEqual(1);
    }
    await page.mouse.up();
    await expect(page).toHaveURL(/\/components\/focus\/?$/);

    // Separately prove the served font is valid in this engine. An unattached FontFace built
    // from the actual response bytes can be decoded without introducing another layout swap.
    await page.unroute('**/fonts/InterVariable.woff2');
    const decoded = await page.evaluate(async () => {
      const response = await fetch('/fonts/InterVariable.woff2');
      if (!response.ok) throw new Error(`Inter returned HTTP ${response.status}`);
      const face = await new FontFace('InterValidation', await response.arrayBuffer()).load();
      return face.status;
    });
    expect(decoded).toBe('loaded');
  } finally {
    release();
  }
});
