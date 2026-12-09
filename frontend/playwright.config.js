// Browser end-to-end tests (scenarios A-G of the FR completion plan).
//
// Isolation: the backend is started with backend/.env.test via the test-env preload
// (throwaway Postgres container "pawpal-test-db", local auth and storage). The
// test-safety guard refuses to start if it would reach Supabase or any non-local
// database. Vite runs on 5175 and proxies /api to that backend on 5099, so the normal
// dev servers (5173 / 5000) are left untouched.
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const FRONTEND = 'http://localhost:5175';
// Care Guide images stored by the E2E API (local driver). A fixed temp folder, so helper
// scripts started by a spec (e.g. the image import) write where the server reads.
export const E2E_GUIDE_STORAGE_DIR = path.join(os.tmpdir(), 'pawpal-e2e-guide-storage');

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: '../docs/evidence/fr/e2e-results.json' }]],
  use: {
    baseURL: FRONTEND,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1366, height: 900 },
  },
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    // Layout widths are measured once (Chrome); every functional scenario runs in both browsers.
    { name: 'msedge', use: { channel: 'msedge' }, testIgnore: /layout-check|nfr-checks/ },
    // Firefox = Playwright's Gecko build (npx playwright install firefox), not the branded stable Firefox app.
    { name: 'firefox', use: { browserName: 'firefox' }, testIgnore: /layout-check|nfr-checks/ },
  ],
  webServer: [
    {
      // Recreate the throwaway DB (fresh, so rows left by the backend suite cannot leak in),
      // migrate + seed it, then start the API on port 5099.
      command: 'npm run test:db:down && npm run test:db:up && npm run test:db:prepare && npm run start:e2e',
      cwd: '../backend',
      url: 'http://localhost:5099/api/health',
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: { PAWPAL_TEST_GUIDE_STORAGE_DIR: E2E_GUIDE_STORAGE_DIR },
    },
    {
      command: 'npx vite --port 5175 --strictPort',
      url: FRONTEND,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { PAWPAL_API_TARGET: 'http://localhost:5099' },
    },
  ],
});
