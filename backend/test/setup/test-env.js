/**
 * Preloaded into EVERY test process (`node --require ./test/setup/test-env.js --test`).
 *
 * 1. Loads backend/.env.test, overriding anything inherited from the shell.
 * 2. Forces the local auth/storage drivers and blanks every Supabase setting, so the
 *    later `require('dotenv').config()` calls in src/ cannot pull live values from
 *    backend/.env (dotenv never overrides a variable that is already set, even to '').
 * 3. Runs the fail-closed guard before any test code can open a connection.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const dotenv = require('dotenv');

const envFile = path.join(__dirname, '..', '..', '.env.test');
const loaded = dotenv.config({ path: envFile, override: true, quiet: true });
if (loaded.error) {
  throw new Error(`[test-env] Cannot read ${envFile}: ${loaded.error.message}`);
}

// One folder per test process: test files run in parallel and some assert on folder contents.
const uploadsDir = path.join(os.tmpdir(), 'pawpal-test-uploads', String(process.pid));
fs.mkdirSync(uploadsDir, { recursive: true });

Object.assign(process.env, {
  NODE_ENV: 'test',
  AUTH_PROVIDER: 'local',
  STORAGE_DRIVER: 'local',
  DATABASE_SSL: 'false',
  DATABASE_SSL_CA: '',
  LOCAL_DATABASE_URL: '',
  SUPABASE_DATABASE_URL: '',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  SUPABASE_SERVICE_ROLE_KEY: '',
  SUPABASE_STORAGE_BUCKET: 'pawpal-test-images',
  UPLOADS_DIR: uploadsDir,
  // Care Guide images (local driver). E2E sets a fixed folder so helper scripts share it with the server.
  GUIDE_STORAGE_DIR: process.env.PAWPAL_TEST_GUIDE_STORAGE_DIR || path.join(uploadsDir, 'guide-storage'),
});

// A test that starts its own server process can choose the port explicitly.
if (process.env.TEST_SERVER_PORT) process.env.PORT = process.env.TEST_SERVER_PORT;

require('../../src/config/test-safety').assertSafeTestDatabase(process.env.DATABASE_URL, process.env);
