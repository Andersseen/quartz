#!/usr/bin/env node
/**
 * Diagnostic probe for the macOS WebKit page-count defect (0.34 §2). Not a test and not a gate.
 *
 * Opens pages sequentially in ONE browser process (one context, page closed after each visit) against a
 * throwaway loopback server that serves a static page, and reports the first page whose navigation does
 * not complete. No Quartz, Angular or repository server is involved.
 *
 *   node scripts/e2e/webkit-page-probe.mjs [--browser webkit|chromium|firefox] [--pages 100] [--timeout 15000]
 *
 * Measured with Playwright 1.59 (webkit-2272) on macOS: page 64 never sends its request. Linux (pinned
 * Playwright image): no failure. Re-run it after a Playwright upgrade before changing PAGE_BUDGET in
 * e2e/support/browser-lease.ts. Exit 0 = all pages loaded, 1 = a navigation stalled, 2 = usage/launch error.
 */
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from '@playwright/test';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const engines = { chromium, firefox, webkit };
const engine = arg('browser', 'webkit');
const pages = Number(arg('pages', '100'));
const timeout = Number(arg('timeout', '15000'));
if (!engines[engine] || !Number.isInteger(pages) || pages < 1 || !(timeout > 0)) {
  console.error(
    'usage: webkit-page-probe.mjs [--browser webkit|chromium|firefox] [--pages N] [--timeout ms]',
  );
  process.exit(2);
}

let requests = 0;
const server = createServer((req, res) => {
  requests++;
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end('<!doctype html><title>probe</title><p>probe</p>');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const report = {
  engine,
  pages,
  timeout,
  platform: `${process.platform}-${process.arch}`,
  completed: 0,
};
const started = Date.now();
let browser;
let code = 0;
try {
  browser = await engines[engine].launch();
  report.browserVersion = browser.version();
  const context = await browser.newContext();
  for (let i = 1; i <= pages; i++) {
    const page = await context.newPage();
    const before = requests;
    try {
      await page.goto(url, { timeout });
    } catch (error) {
      report.stalledAtPage = i;
      report.requestReachedServer = requests > before;
      report.browserAgeMs = Date.now() - started;
      report.error = String(error.message).split('\n')[0];
      code = 1;
      break;
    }
    await page.close();
    report.completed = i;
  }
} catch (error) {
  report.error = String(error.message).split('\n')[0];
  code = 2;
} finally {
  report.durationMs = Date.now() - started;
  console.log(JSON.stringify(report, null, 2));
  server.close();
  // A stalled WebKit process may not close: never wait on it.
  if (browser)
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000).unref())]);
  process.exit(code);
}
