import { defineConfig, devices } from '@playwright/test';
import { BASE_URL, WRITE } from './support/env.js';

export default defineConfig({
  testDir: './tests',
  // One worker: the suite shares one term and one login-rate limit, and the write specs change data in order.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  globalSetup: './support/global-setup.js',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  // Write tests (tagged @write) are skipped unless PP_WRITE=1.
  grepInvert: WRITE ? undefined : /@write/,
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
