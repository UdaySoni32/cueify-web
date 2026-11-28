import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:3105',
    viewport: { width: 390, height: 844 },
    headless: true,
    launchOptions: {
      executablePath: '/usr/bin/chromium',
    },
  },
});
