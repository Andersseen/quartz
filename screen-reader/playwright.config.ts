import { resolve } from 'node:path';
import { withGuidepup } from '@guidepup/playwright';
import { devices } from '@playwright/test';

const outputDir = resolve(__dirname, '../test-results/screen-reader');

export default withGuidepup({
  testDir: './specs',
  outputDir: resolve(outputDir, 'cases'),
  reporter: [['list'], ['json', { outputFile: resolve(outputDir, 'report.json') }]],
  timeout: 90_000,
  retries: 0,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://127.0.0.1:5187',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'voiceover', use: { ...devices['Desktop Safari'] } },
    { name: 'nvda', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: {
    command: 'node scripts/preview-static.mjs dist/analog/public 5187',
    cwd: resolve(__dirname, '..'),
    url: 'http://127.0.0.1:5187',
  },
});
