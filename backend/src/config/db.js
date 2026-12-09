const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');

// PostgreSQL DATE (OID 1082) is a calendar day with no time zone. By default node-pg turns
// it into a JS Date at local midnight, which serialises to the PREVIOUS day in UTC for
// users east of UTC (Dhaka, UTC+6). Keep it as the plain 'YYYY-MM-DD' string instead.
types.setTypeParser(1082, (value) => value);
require('dotenv').config();
const { assertSafeTestDatabase } = require('./test-safety');

const LOCAL_FALLBACK_URL = 'postgresql://pawpal:pawpal_dev_password@localhost:5433/pawpal_dev';

function isSupabaseHost(connectionString) {
  try {
    return /\.supabase\.(co|com)$/i.test(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

/**
 * Optional SSL for hosted PostgreSQL (e.g. the Supabase session pooler).
 *
 *   DATABASE_SSL unset/false            -> no SSL (local Docker; original behaviour)
 *   DATABASE_SSL=true + DATABASE_SSL_CA -> encrypted, server certificate verified against that CA file
 *   DATABASE_SSL=true (no CA)           -> encrypted, certificate NOT verified (a warning is logged)
 *
 * DATABASE_SSL_CA may be absolute or relative to the backend/ folder.
 */
function buildSslConfig(env = process.env) {
  if (String(env.DATABASE_SSL || '').trim().toLowerCase() !== 'true') {
    return undefined;
  }
  if (env.DATABASE_SSL_CA) {
    const caPath = path.resolve(__dirname, '../..', env.DATABASE_SSL_CA);
    return { rejectUnauthorized: true, ca: fs.readFileSync(caPath, 'utf8') };
  }
  return { rejectUnauthorized: false };
}

const connectionString = process.env.DATABASE_URL || LOCAL_FALLBACK_URL;

// Fail closed: automated tests may only ever touch a local throwaway "*test*" database.
assertSafeTestDatabase(connectionString);

const ssl = buildSslConfig();

// The Supabase pooler also accepts unencrypted connections, so never talk to it without SSL.
if (!ssl && isSupabaseHost(connectionString)) {
  throw new Error('DATABASE_URL points to Supabase but DATABASE_SSL is not "true". Refusing an unencrypted connection.');
}
if (ssl && ssl.rejectUnauthorized === false) {
  console.warn('[db] SSL enabled without certificate verification. Set DATABASE_SSL_CA to verify the server certificate.');
}

const pool = new Pool({ connectionString, ssl });

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client', err);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
  buildSslConfig,
  isSupabaseHost,
};
