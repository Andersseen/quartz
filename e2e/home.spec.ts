import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from './support/test';
import { gotoReady } from './support/readiness';
import { isEnvironmentNoise } from './support/diagnostics';

/** Navigate, wait for hydration, and let entrance transitions finish so axe sees final colours. */
const go = async (page: Page, url: string) => {
  await gotoReady(page, url);
  await settled(page);
};

const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

function trackConsole(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (
      (message.type() === 'error' || message.type() === 'warning') &&
      !isEnvironmentNoise(message.text())
    ) {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  return problems;
}

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('Home page content', () => {
  test.beforeEach(async ({ page }) => {
    await go(page, '/');
  });

  test('shows branding, the headline and the primary actions', async ({ page }) => {
    await expect(
      page.getByRole('banner').getByRole('link', { name: /Quartz Headless/ }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Behaviour for the interfaces you own.',
    );
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: 'Quick start' })).toHaveAttribute(
      'href',
      '/docs/getting-started/quick-start',
    );
    await expect(main.getByRole('link', { name: 'Components', exact: true })).toHaveAttribute(
      'href',
      '/components',
    );
  });

  test('states the published npm version with the support that version has', async ({ page }) => {
    const body = page.locator('body');
    await expect(body).toContainText(/npm 0\.22\.0\s*·\s*tested on Angular 21\.2 and 22/);
    await expect(body).not.toContainText('does not install on Angular 22');
    await expect(body).toContainText(
      'npm install @quartz-headless/core @quartz-headless/primitives',
    );
    for (const unpublished of ['0.18.0', '0.20.0', '0.21.0']) {
      await expect(body).not.toContainText(unpublished);
    }
    // The previous copy claimed plain "Angular 21".
    await expect(page.getByText(/Angular 21(?!\.)/)).toHaveCount(0);
  });

  test('has no stale primitive counts and derives counts from the catalogue', async ({ page }) => {
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const stale of ['17 controls', '17 Primitives', '20 primitives', '36 ']) {
      expect(text).not.toContain(stale);
    }
    expect(text).toContain('10 Core APIs');
    expect(text).toMatch(/34 primitive families/);
  });

  test('has a single h1 and a sensible heading outline', async ({ page }) => {
    await expect(page.locator('h1')).toHaveCount(1);
    const levels = await page
      .locator('main h1, main h2, main h3')
      .evaluateAll((nodes) => nodes.map((node) => Number(node.tagName[1])));
    for (let i = 1; i < levels.length; i++)
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  });

  test('footer shows the current year and real project links', async ({ page }) => {
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText(`© ${new Date().getFullYear()} Andersseen`);
    await expect(footer).not.toContainText('2024 Quartz');
    await expect(footer.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/Andersseen/quartz',
    );
  });

  test('links all resolve to documentation pages', async ({ page, request }) => {
    const hrefs = await page
      .locator('main a[href^="/docs"], main a[href^="/components"]')
      .evaluateAll((links) => [...new Set(links.map((a) => a.getAttribute('href') as string))]);
    expect(hrefs.length).toBeGreaterThan(15);
    for (const href of hrefs) {
      const response = await request.get(href);
      expect(response.status(), href).toBe(200);
    }
  });
});

test.describe('Hero plasma background', () => {
  test('is decorative, settles on a rendering mode and never widens the page', async ({ page }) => {
    await go(page, '/');
    const plasma = page.locator('app-hero-plasma');
    await expect(plasma).toHaveAttribute('aria-hidden', 'true');
    // animated (GPU), still (slow device) or fallback (no WebGL2 / software renderer: CSS only).
    await expect(plasma).toHaveAttribute('data-mode', /^(animated|still|fallback)$/);
    if ((await plasma.getAttribute('data-mode')) !== 'fallback') {
      await expect(plasma.locator('canvas')).toHaveClass(/is-live/);
    }
    expect(await noOverflow(page)).toBe(true);
  });

  // An explicit context, as in "respects prefers-reduced-motion" below: `test.use({ reducedMotion })`
  // does not reach matchMedia in this project's Firefox.
  test('never animates under reduced motion: a still frame or the CSS backdrop', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await go(page, '/');
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
      true,
    );
    await expect(page.locator('app-hero-plasma')).toHaveAttribute(
      'data-mode',
      /^(still|fallback)$/,
    );
    await context.close();
  });
});

test.describe('Hero demo', () => {
  test.beforeEach(async ({ page }) => {
    await go(page, '/');
  });

  test('the slider responds to the keyboard and exposes ARIA', async ({ page }) => {
    const thumb = page.getByRole('slider', { name: 'Volume' });
    await expect(thumb).toHaveAttribute('aria-valuenow', '40');
    await expect(thumb).toHaveAttribute('aria-valuetext', '40 percent');
    await thumb.focus();
    await page.keyboard.press('ArrowRight');
    await expect(thumb).toHaveAttribute('aria-valuenow', '41');
    await page.keyboard.press('End');
    await expect(thumb).toHaveAttribute('aria-valuenow', '100');
    await expect(page.getByTestId('volume-readout')).toHaveText('100%');
  });

  test('the slider responds to pointer input', async ({ page }) => {
    const thumb = page.getByRole('slider', { name: 'Volume' });
    const track = page.locator('app-volume-demo [qzSliderTrack]');
    await track.scrollIntoViewIfNeeded();
    const box = (await track.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
    await expect
      .poll(async () => Number(await thumb.getAttribute('aria-valuenow')))
      .toBeGreaterThan(80);
  });

  test('the switch mutes and disables the slider (controlled state)', async ({ page }) => {
    const mute = page.getByRole('switch', { name: 'Mute' });
    await expect(mute).toHaveAttribute('aria-checked', 'false');
    await mute.focus();
    await page.keyboard.press('Space');
    await expect(mute).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('volume-readout')).toHaveText('Muted');
    await expect(page.getByRole('slider', { name: 'Volume' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('Preview and Code are a keyboard-operable tab pair showing the same component', async ({
    page,
  }) => {
    const preview = page.getByRole('tab', { name: 'Preview' }).first();
    const code = page.getByRole('tab', { name: 'Code' }).first();
    await expect(preview).toHaveAttribute('aria-selected', 'true');
    await preview.focus();
    await page.keyboard.press('ArrowRight');
    await expect(code).toHaveAttribute('aria-selected', 'true');
    const source = page.getByRole('tabpanel', { name: /Code|Preview/ }).first();
    void source;
    const pre = page.getByLabel('Volume control source code');
    await expect(pre).toBeVisible();
    await expect(pre).toContainText('qzSlider');
    await expect(pre).toContainText('qzSwitch');
    await expect(pre).toContainText("from '@quartz-headless/primitives'");
  });

  test('switching Preview and Code never changes the frame height', async ({ page }) => {
    const frame = page.locator('app-demo-showcase').first();
    const before = (await frame.boundingBox())!.height;
    await page.getByRole('tab', { name: 'Code' }).first().click();
    await expect(page.getByLabel('Volume control source code')).toBeVisible();
    expect((await frame.boundingBox())!.height).toBeCloseTo(before, 0);
  });

  test('the skin picker restyles the demo while the behaviour stays the same', async ({ page }) => {
    const brutal = page.getByRole('button', { name: 'Brutalist' });
    await brutal.scrollIntoViewIfNeeded();
    await brutal.click();
    await expect(brutal).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Quartz', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const thumb = page.getByRole('slider', { name: 'Volume' });
    await thumb.focus();
    await page.keyboard.press('End');
    await expect(thumb).toHaveAttribute('aria-valuenow', '100');
    await page.getByRole('button', { name: 'Soft' }).click();
    // State is not reset by a new skin.
    await expect(thumb).toHaveAttribute('aria-valuenow', '100');
  });

  test('displayed code is the real component source and imports only public entry points', async () => {
    for (const file of [
      'src/app/pages/home/demos/volume-demo.component.ts',
      'src/app/pages/home/demos/settings-dialog-demo.component.ts',
    ]) {
      const source = readFileSync(file, 'utf8');
      const quartzImports = [...source.matchAll(/from '(@quartz-headless[^']*)'/g)].map(
        (m) => m[1],
      );
      expect(quartzImports.length).toBeGreaterThan(0);
      for (const specifier of quartzImports) {
        expect(specifier).toMatch(/^@quartz-headless\/(core|primitives)(\/forms)?$/);
      }
      expect(source).not.toMatch(/packages\/|\/src\/|dist\//);
    }
  });
});

test.describe('Composition demo (Dialog + Select)', () => {
  test('opens, selects, applies and restores focus; Escape closes only the top layer', async ({
    page,
  }) => {
    await go(page, '/');
    const opener = page.getByRole('button', { name: 'Export settings…' });
    await opener.scrollIntoViewIfNeeded();
    await expect(opener).toBeVisible();
    // Keyboard open: Safari does not focus a button on mouse click, so there would be nothing
    // for the focus restorer to return to.
    await opener.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Export format' });
    await expect(dialog).toBeVisible();
    const trigger = dialog.getByRole('button', { name: /^Format/ });
    await trigger.click();
    await expect(page.getByRole('listbox')).toBeVisible();

    // Escape closes the popup first, the dialog stays.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(dialog).toBeVisible();

    await trigger.click();
    await page.getByRole('option', { name: 'JSON' }).click();
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('export-format-readout')).toContainText('JSON');
    await expect(opener).toBeFocused();
  });

  test('Escape closes the dialog and focus returns to the opener', async ({ page }) => {
    await go(page, '/');
    const opener = page.getByRole('button', { name: 'Export settings…' });
    await opener.scrollIntoViewIfNeeded();
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Export format' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('the dialog passes axe while open', async ({ page }) => {
    await go(page, '/');
    const opener = page.getByRole('button', { name: 'Export settings…' });
    await opener.scrollIntoViewIfNeeded();
    await opener.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await settled(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
});

test.describe('Install command', () => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 667 },
  ]) {
    test(`is on the first screen at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await go(page, '/');
      const command = page.getByLabel('Install command', { exact: true });
      await expect(command).toHaveText(
        '$ npm install @quartz-headless/core @quartz-headless/primitives',
      );
      await expect(command).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: 'Copy install command' })).toBeInViewport({
        ratio: 1,
      });
    });
  }

  test('the page has five sections', async ({ page }) => {
    await go(page, '/');
    await expect(page.locator('main section')).toHaveCount(5);
  });

  test('the comparison links to the full guide, which says when not to choose Quartz', async ({
    page,
  }) => {
    await go(page, '/');
    await page.getByRole('link', { name: /Full comparison/ }).click();
    await expect(page).toHaveURL(/\/docs\/guides\/comparison\/?$/);
    await expect(page.getByRole('heading', { name: 'When not to choose Quartz' })).toBeVisible();
  });

  test('a successful copy is reported only after the clipboard resolves', async ({
    page,
    browserName,
  }) => {
    await go(page, '/');
    type State = { label: string; status: string };
    type Probe = { __copied: string[]; __release?: () => void; __states: State[] };
    // Two things are kept off the wall clock. The write stays pending until the test releases it,
    // so "not reported before it resolves" is checked against a deterministic state. And the
    // "Copied" feedback only lasts 2 s, so rather than racing it with separate assertions, a
    // MutationObserver records every (button label, status line) pair as it is rendered and the
    // test asserts on that record.
    await page.evaluate(() => {
      const probe = window as unknown as Probe;
      probe.__copied = [];
      probe.__states = [];
      const button = document.querySelector('button[aria-label="Copy install command"]');
      const status = document.querySelector('[data-testid="copy-status"]');
      const record = () =>
        probe.__states.push({
          label: button?.textContent?.trim() ?? '',
          status: status?.textContent?.trim() ?? '',
        });
      new MutationObserver(record).observe(document.querySelector('#install') as Element, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: (text: string) =>
            new Promise<void>((resolve) => {
              probe.__release = () => {
                probe.__copied.push(text);
                resolve();
              };
            }),
        },
      });
    });
    void browserName;
    const states = () => page.evaluate(() => (window as unknown as Probe).__states);
    const button = page.getByRole('button', {
      name: 'Copy install command',
    });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    await expect
      .poll(() => page.evaluate(() => typeof (window as unknown as Probe).__release))
      .toBe('function'); // the clipboard write has started and is pending
    await expect(button).toHaveText('Copy');
    expect((await states()).filter((state) => /copied/i.test(state.label + state.status))).toEqual(
      [],
    );
    await page.evaluate(() => (window as unknown as Probe).__release?.());
    await expect
      .poll(async () =>
        (await states()).some((state) => state.label === 'Copied' && /copied/i.test(state.status)),
      )
      .toBe(true);
    expect(await page.evaluate(() => (window as unknown as Probe).__copied)).toEqual([
      'npm install @quartz-headless/core @quartz-headless/primitives',
    ]);
  });

  test('a rejected clipboard write is reported as a failure, never as copied', async ({ page }) => {
    await go(page, '/');
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
      }),
    );
    const button = page.getByRole('button', { name: 'Copy install command' });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    await expect(button).toHaveText('Copy failed');
    await expect(page.getByTestId('copy-status')).toContainText('blocked');
    await expect(page.getByText('Copied', { exact: true })).toHaveCount(0);
  });

  test('a missing Clipboard API is reported as unavailable', async ({ page }) => {
    await go(page, '/');
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
    );
    const button = page.getByRole('button', { name: 'Copy install command' });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    await expect(page.getByTestId('copy-status')).toContainText('not available');
  });
});

test.describe('Header and mobile navigation', () => {
  test('desktop: marks the current route', async ({ page }) => {
    await go(page, '/components');
    const nav = page.getByRole('navigation', { name: 'Primary' });
    await expect(nav.getByRole('link', { name: 'Components' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(nav.getByRole('link', { name: 'Home' })).not.toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test.describe('mobile', () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test('closed menu links are not focusable; toggle reports aria-expanded', async ({ page }) => {
      await go(page, '/');
      const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toHaveCount(0);
      // Tab through the header: only logo, toggle and GitHub are reachable, never menu links.
      await page.keyboard.press('Tab'); // skip link
      await page.keyboard.press('Tab');
      const reached: string[] = [];
      for (let i = 0; i < 4; i++) {
        reached.push(
          await page.evaluate(
            () =>
              document.activeElement?.getAttribute('aria-label') ??
              document.activeElement?.textContent?.trim() ??
              '',
          ),
        );
        await page.keyboard.press('Tab');
      }
      expect(reached.join('|')).not.toContain('Components');
    });

    test('opens, closes with Escape and restores focus to the toggle', async ({ page }) => {
      await go(page, '/');
      const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const mobile = page.getByRole('navigation', { name: 'Mobile navigation' });
      await expect(mobile.getByRole('link', { name: 'Home' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await mobile.getByRole('link', { name: 'Docs' }).focus();
      await page.keyboard.press('Escape');
      await expect(mobile).toHaveCount(0);
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toBeFocused();
    });

    test('dismisses on outside press and on navigation', async ({ page }) => {
      await go(page, '/');
      const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
      await toggle.click();
      await page.getByTestId('mobile-nav-backdrop').click({ position: { x: 20, y: 600 } });
      await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toHaveCount(0);

      await toggle.click();
      await page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link', { name: 'Components' })
        .click();
      await expect(page).toHaveURL(/\/components/);
      await expect(page.getByRole('button', { name: 'Toggle navigation menu' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    });

    test('open menu passes axe', async ({ page }) => {
      await go(page, '/');
      await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
      await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
      await settled(page);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });
});

test.describe('Responsive layout', () => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    test(`home has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await go(page, '/');
      expect(await noOverflow(page)).toBe(true);
      // Code view stays inside its frame and scrolls internally.
      await page.getByRole('tab', { name: 'Code' }).first().click();
      expect(await noOverflow(page)).toBe(true);
      const pre = page.getByLabel('Volume control source code');
      await expect(pre).toBeVisible();
      const box = (await pre.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    });
  }

  test('touch targets in the header and hero are at least 40px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await go(page, '/');
    for (const locator of [
      page.getByRole('button', { name: 'Toggle navigation menu' }),
      page.getByRole('main').getByRole('link', { name: 'Quick start' }),
      page.getByRole('main').getByRole('link', { name: 'Components', exact: true }),
      page.getByRole('button', { name: 'Copy install command' }),
    ]) {
      const box = (await locator.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(40);
      expect(box.width).toBeGreaterThanOrEqual(40);
    }
  });
});

test.describe('Metadata and quality', () => {
  test('prerendered HTML carries route-specific metadata', async ({ request }) => {
    const home = await (await request.get('/')).text();
    expect(home).toContain(
      '<title>Quartz Headless: unstyled, accessible Angular primitives</title>',
    );
    expect(home).toContain('<link rel="canonical" href="https://quartz-headless.andersseen.dev/"');
    expect(home).toContain('property="og:url" content="https://quartz-headless.andersseen.dev/"');
    expect(home).toContain('name="twitter:card"');
    expect(home).toContain('property="og:site_name"');

    const catalogue = await (await request.get('/components')).text();
    expect(catalogue).toContain('<title>Component catalogue · Quartz Headless</title>');
    expect(catalogue).toContain('href="https://quartz-headless.andersseen.dev/components/"');
    expect(catalogue.match(/rel="canonical"/g)).toHaveLength(1);
  });

  test('robots.txt and sitemap.xml are published for the production origin', async ({
    request,
  }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain('Sitemap: https://quartz-headless.andersseen.dev/sitemap.xml');
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('<loc>https://quartz-headless.andersseen.dev/</loc>');
    expect(sitemap).toContain('<loc>https://quartz-headless.andersseen.dev/components/</loc>');
    expect(sitemap).toContain(
      '<loc>https://quartz-headless.andersseen.dev/docs/primitives/select/</loc>',
    );
    expect(sitemap).not.toContain('e2e-');
  });

  test('client navigation from home to a doc page does not leave site metadata behind', async ({
    page,
  }) => {
    await go(page, '/');
    await page.getByRole('banner').getByRole('link', { name: 'Docs' }).click();
    await expect(page).toHaveURL(/\/docs\/?$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://quartz-headless.andersseen.dev/docs/',
    );
    await expect(page).not.toHaveTitle(/unstyled, accessible Angular primitives$/);
  });

  test('loads without console errors, warnings or hydration errors', async ({ page }) => {
    const problems = trackConsole(page);
    await go(page, '/');
    await page.getByRole('tab', { name: 'Code' }).first().click();
    await page.getByRole('button', { name: 'Export settings…' }).scrollIntoViewIfNeeded();
    expect(problems).toEqual([]);
  });

  test('passes axe in preview and code states', async ({ page }) => {
    await go(page, '/');
    let results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(',')}`),
    ).toEqual([]);
    await page.getByRole('tab', { name: 'Code' }).first().click();
    await settled(page); // the panel cross-fades in
    results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test('respects prefers-reduced-motion: content is visible and the menu does not animate', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: 'reduce',
      viewport: { width: 375, height: 667 },
    });
    const page = await context.newPage();
    await go(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
    const animation = await page
      .getByRole('navigation', { name: 'Mobile navigation' })
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe('none');
    await context.close();
  });
});
