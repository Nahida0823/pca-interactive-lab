import { defineConfig } from '@playwright/test';

const port = Number(process.env.PCA_TEST_PORT || 4179);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.mjs', workers: 2, timeout: 45_000,
  use: { baseURL, channel: process.env.PCA_CHROME_CHANNEL, viewport: { width: 1440, height: 950 } },
  webServer: { command: `npm run preview -- --port ${port} --strictPort`, url: baseURL, reuseExistingServer: !process.env.CI },
});
