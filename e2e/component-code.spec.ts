import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/test';
import { gotoReady } from './support/readiness';

const PRIORITY = [
  'dialog',
  'menu',
  'combobox',
  'tabs',
  'tree',
  'popover',
  'tooltip',
  'date-picker',
];
const read = (file: string) => readFileSync(`src/app/docs-demos/${file}`, 'utf8').trim();

test('every component page shows the code of each of its examples', async ({
  page,
  request,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'one content pass over every component page');
  test.setTimeout(120_000);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const paths = [...sitemap.matchAll(/<loc>https:\/\/[^/]+(\/components\/[^<]+)<\/loc>/g)].map(
    (match) => match[1],
  );
  expect(paths.length).toBeGreaterThan(40);
  const problems: string[] = [];
  for (const path of paths) {
    await gotoReady(page, path, { path: /./ });
    const tabs = page.locator('app-component-example').getByRole('tab', { name: 'Code' });
    const examples = await tabs.count();
    for (let index = 0; index < examples; index++) await tabs.nth(index).click();
    const blocks = page.locator('app-example-code');
    await expect(blocks, path).toHaveCount(Math.max(examples, 1));
    for (const block of await blocks.all()) {
      const source = block.locator('pre').first();
      await expect(source, path).toBeVisible();
      if (!/from '@quartz-headless\//.test(await source.innerText()))
        problems.push(`${path}: the code does not import Quartz`);
    }
    // The sentence about copying may only appear where the playground has code to copy.
    const promises = await page.getByText('copy the usage code').count();
    const playgroundCode = await page.locator('.doq-pg-panel pre').count();
    if (promises > playgroundCode) problems.push(`${path}: promises usage code it does not have`);
  }
  expect(problems).toEqual([]);
});

for (const slug of PRIORITY) {
  test(`${slug}: the Code view is the file that runs, highlighted`, async ({ page }) => {
    await gotoReady(page, `/components/${slug}/`, { path: /./ });
    const example = page.locator('app-component-example').last();
    await example.getByRole('tab', { name: 'Code' }).click();
    await expect(example.locator('.example-file').first()).toBeVisible();
    for (const block of await example.locator('.example-file').all()) {
      const name = (await block.locator('span').first().innerText()).trim();
      await expect(block.locator('pre')).toHaveText(read(name), { useInnerText: false });
      expect(await block.locator('pre .token').count(), name).toBeGreaterThan(5);
    }
  });
}

test('copying an example writes the exact file, and the preview keeps its state', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (text: string) => {
          (window as unknown as { __copied: string }).__copied = text;
          return Promise.resolve();
        },
      },
    });
  });
  await gotoReady(page, '/components/tabs/', { path: /./ });
  const example = page.locator('app-component-example');
  await example.getByRole('tab', { name: 'Billing' }).first().click();
  await example.getByRole('tab', { name: 'Code' }).click();
  const copy = example.getByRole('button', { name: 'Copy tabs.demo.html' });
  await copy.click();
  await expect(copy).toHaveText('Copied');
  expect(await page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toBe(
    read('tabs.demo.html'),
  );
  await example.getByRole('tab', { name: 'Preview' }).click();
  await expect(example.getByText('Billing panel').first()).toBeVisible();
});

test('the Code view passes axe and stays inside a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await gotoReady(page, '/components/dialog/', { path: /./ });
  await page.getByRole('tab', { name: 'Code' }).click();
  await expect(page.locator('.example-source').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const { violations } = await new AxeBuilder({ page }).include('.component-example').analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
});
