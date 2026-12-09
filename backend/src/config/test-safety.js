/**
 * Fail-closed guard that keeps automated tests away from live data.
 *
 * "Test context" = NODE_ENV=test, or any process started by `node --test`
 * (Node sets NODE_TEST_CONTEXT in every test-runner child process).
 *
 * In a test context:
 *   - the database must be on this machine (localhost / 127.0.0.1 / ::1),
 *     must not be a Supabase host, and its name must contain "test";
 *   - no real Supabase client may be created (tests inject in-memory mocks).
 *
 * Outside a test context these functions do nothing.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function isTestContext(env = process.env) {
  return env.NODE_ENV === 'test' || Boolean(env.NODE_TEST_CONTEXT);
}

function refuse(reason) {
  const err = new Error(
    `[test-safety] Refusing to run tests: ${reason} ` +
      'Tests must use the throwaway database from backend/.env.test (see backend/test/README.md).'
  );
  err.code = 'TEST_SAFETY';
  return err;
}

function assertSafeTestDatabase(connectionString, env = process.env) {
  if (!isTestContext(env)) return;

  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw refuse('DATABASE_URL is missing or not a valid URL.');
  }

  const host = url.hostname.toLowerCase();
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));

  if (/supabase\.(co|com)$/i.test(host)) {
    throw refuse(`DATABASE_URL points to a Supabase host (${host}).`);
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw refuse(`DATABASE_URL host "${host}" is not a local address.`);
  }
  if (!/test/i.test(dbName)) {
    throw refuse(`database name "${dbName}" does not contain "test".`);
  }
  if (env.SUPABASE_DATABASE_URL) {
    throw refuse('SUPABASE_DATABASE_URL is set in the test environment.');
  }
}

function assertNoLiveSupabaseInTests(what, env = process.env) {
  if (!isTestContext(env)) return;
  const err = refuse(`attempted to create a real Supabase ${what} client. Inject a mock instead.`);
  err.status = 503;
  throw err;
}

module.exports = {
  isTestContext,
  assertSafeTestDatabase,
  assertNoLiveSupabaseInTests,
};
