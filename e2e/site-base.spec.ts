import { expect, test } from './support/test';
import { gotoReady } from './support/readiness';

const ORIGIN = 'https://quartz-headless.andersseen.dev';

/** Records, from the first parsed node on, every heading and loading text a reader could see. */
interface LoadRecord {
  blanks: number;
  loading: number;
  headings: Set<Node>;
  seen: boolean;
}

test.describe('documentation pages while they load', () => {
  for (const path of [
    '/docs/getting-started/installation/',
    '/docs/primitives/select/',
    '/docs/reference/api/primitives/',
  ]) {
    test(`${path} keeps its title on screen from the first paint`, async ({ page }) => {
      await page.addInitScript(() => {
        const record: LoadRecord = { blanks: 0, loading: 0, headings: new Set(), seen: false };
        (window as unknown as { __load: LoadRecord }).__load = record;
        const check = () => {
          const heading = document.querySelector('app-root h1');
          if (heading?.textContent?.trim()) {
            record.seen = true;
            record.headings.add(heading);
          } else if (record.seen) record.blanks++;
          if (/Loading documentation/.test(document.body?.textContent ?? '')) record.loading++;
        };
        new MutationObserver(check).observe(document, { childList: true, subtree: true });
      });
      await gotoReady(page, path, { path: /./ });
      const result = await page.evaluate(() => {
        const record = (window as unknown as { __load: LoadRecord }).__load;
        return { ...record, headings: record.headings.size };
      });
      expect(result).toEqual({ seen: true, blanks: 0, loading: 0, headings: 1 });
    });
  }
});

test.describe('search engine and cache metadata', () => {
  test('no sitemap URL redirects, and each one is its page canonical', async ({ request }) => {
    test.setTimeout(120_000);
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(urls.length).toBeGreaterThan(400);
    const problems: string[] = [];
    for (const url of urls) {
      const response = await request.get(url.slice(ORIGIN.length), { maxRedirects: 0 });
      if (response.status() !== 200) problems.push(`${url} answers ${response.status()}`);
      const canonical = [
        ...(await response.text()).matchAll(/<link[^>]+rel="canonical"[^>]*href="([^"]+)"/g),
      ].map((match) => match[1]);
      if (canonical.length !== 1 || canonical[0] !== url)
        problems.push(`${url} has canonical ${JSON.stringify(canonical)}`);
    }
    expect(problems).toEqual([]);
  });

  test('hashed assets are cached for a year and HTML is not', async ({ request }) => {
    const response = await request.get('/');
    expect(response.headers()['cache-control'] ?? '').not.toContain('immutable');
    const asset = (await response.text()).match(/(?:src|href)="\/?(assets\/[^"]+\.js)"/)?.[1];
    expect(asset).toBeDefined();
    expect((await request.get(`/${asset}`)).headers()['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  test('shared links have an image and test pages are not indexable', async ({ request }) => {
    for (const path of ['/', '/components/dialog/', '/docs/primitives/dialog/']) {
      const html = await (await request.get(path)).text();
      expect(html, path).toContain(`property="og:image" content="${ORIGIN}/og.png"`);
      expect(html, path).toContain('name="twitter:card" content="summary_large_image"');
      expect(html, path).not.toContain('name="robots"');
    }
    const image = await request.get('/og.png');
    expect(image.headers()['content-type']).toBe('image/png');
    const fixture = await (await request.get('/e2e-forms/')).text();
    expect(fixture).toContain('name="robots" content="noindex"');
    // A crawler that may not fetch the page never sees its noindex.
    expect(await (await request.get('/robots.txt')).text()).not.toContain('e2e-');
  });

  test('leaving a documentation page moves the canonical along', async ({ page }) => {
    await gotoReady(page, '/docs/primitives/select/', { path: /./ });
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveAttribute('href', `${ORIGIN}/docs/primitives/select/`);
    await page.locator('nav.doq-sidebar a[href="/docs/primitives/tabs"]').click();
    await expect(canonical).toHaveAttribute('href', `${ORIGIN}/docs/primitives/tabs/`);
    await page.getByRole('banner').getByRole('link', { name: 'Components' }).first().click();
    await expect(canonical).toHaveAttribute('href', `${ORIGIN}/components/`);
    await expect(canonical).toHaveCount(1);
  });
});
