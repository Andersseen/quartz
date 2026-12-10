import { defineConfig, devices } from '@playwright/test';

/**
 * Browser flows for the first-use adoption harness (scripts/consumer/adoption.mjs, 0.33). The harness
 * sets CONSUMER_BASE_URL (an identity-verified loopback address), ADOPTION_ARTIFACT, ADOPTION_SCENARIO
 * and ADOPTION_EXAMPLES. No retries, no raised timeouts.
 */
export default defineConfig({
  testDir: './consumer/e2e-adoption',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['json']],
  outputDir: 'test-results-adoption',
  use: {
    baseURL: process.env.CONSUMER_BASE_URL ?? 'http://127.0.0.1:4300',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    reducedMotion: 'no-preference',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
