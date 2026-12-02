import { defineConfig, devices } from '@playwright/test';

/**
 * Browser suite for the UPGRADE scenario (consumer/upgrade-app, `scripts/consumer/upgrade.mjs`). The
 * harness sets CONSUMER_BASE_URL (an identity-verified loopback address) and UPGRADE_PHASE. No retries.
 */
export default defineConfig({
  testDir: './consumer/e2e-upgrade',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['json']],
  outputDir: 'test-results-upgrade',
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
