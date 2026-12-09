/**
 * Server-only Supabase admin client (service role).
 *
 * SECURITY: the service role key bypasses all Supabase access rules. It is read
 * from backend/.env only and must never be sent to the browser or bundled into
 * frontend code. The client is created lazily, so the app runs without any
 * Supabase settings when everything is configured as `local`.
 */
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();
const { assertNoLiveSupabaseInTests } = require('./test-safety');

let adminClient = null;

function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabaseAdmin() {
  if (adminClient) return adminClient;
  // Tests inject a mock through setSupabaseAdminForTests; never build a real client there.
  assertNoLiveSupabaseInTests('admin');
  if (!isSupabaseConfigured()) {
    const err = new Error('Supabase is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing).');
    err.status = 503;
    throw err;
  }
  adminClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}

let anonFactoryOverride = null;

/**
 * New anon (publishable key) client per call. Used server-side only, to check a user's
 * email + password against Supabase Auth. A fresh client per request means no auth state
 * is ever shared between concurrent logins.
 */
function createSupabaseAnonClient() {
  if (anonFactoryOverride) return anonFactoryOverride();
  assertNoLiveSupabaseInTests('anon');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    const err = new Error('Supabase Auth is not configured (SUPABASE_URL / SUPABASE_ANON_KEY missing).');
    err.status = 503;
    throw err;
  }
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Test hook: replace the anon client factory with a mock factory (pass null to reset). */
function setSupabaseAnonFactoryForTests(factory) {
  anonFactoryOverride = factory;
}

/** Test hook: replace the client with a mock (pass null to reset). */
function setSupabaseAdminForTests(client) {
  adminClient = client;
}

module.exports = {
  getSupabaseAdmin,
  createSupabaseAnonClient,
  isSupabaseConfigured,
  setSupabaseAdminForTests,
  setSupabaseAnonFactoryForTests,
};
