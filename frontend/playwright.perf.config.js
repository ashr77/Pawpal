// NFR-01 performance measurement (spec section 4: "render primary content within 3 seconds in at
// least 18 of 20 measured loads per page under the fixed lab setup").
//
// Lab setup: production build served by `vite preview` (port 5176), isolated test API (port 5099)
// on a freshly recreated throwaway database, Google Chrome stable, same Windows machine, localhost.
// No live Supabase data is involved.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './perf',
  outputDir: './test-results-perf',
  workers: 1,
  retries: 0,
  timeout: 15 * 60_000,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5176', channel: 'chrome', viewport: { width: 1366, height: 900 } },
  webServer: [
    {
      command: 'npm run test:db:down && npm run test:db:up && npm run test:db:prepare && npm run start:e2e',
      cwd: '../backend',
      url: 'http://localhost:5099/api/health',
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'ignore',
    },
    {
      command: 'npx vite build && npx vite preview --port 5176 --strictPort',
      url: 'http://localhost:5176',
      timeout: 180_000,
      reuseExistingServer: false,
      env: { PAWPAL_API_TARGET: 'http://localhost:5099' },
    },
  ],
});
