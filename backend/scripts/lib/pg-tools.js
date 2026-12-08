/**
 * Shared helpers for the database transfer / verification scripts.
 * Never prints connection strings, passwords or keys.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

// Dependency order: parents before children.
// Not copied: `session` (users simply log in again) and `pgmigrations`
// (each database keeps its own record of applied migrations).
const TABLES = ['users', 'clinics', 'rescue_reports', 'rescue_updates', 'help_offers', 'pets', 'pet_health_records'];

// Return every value as the exact text PostgreSQL sent, so timestamps keep
// microsecond precision and nothing is re-formatted by JavaScript on the way.
const RAW_TEXT_TYPES = { getTypeParser: () => (value) => value };

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function isLocal(url) {
  return ['localhost', '127.0.0.1', '::1'].includes(hostOf(url));
}

function describe(url) {
  if (isLocal(url)) return 'local Docker PostgreSQL';
  if (/\.supabase\.(co|com)$/i.test(hostOf(url))) return 'Supabase PostgreSQL';
  return 'remote PostgreSQL';
}

function sslFor(url) {
  if (isLocal(url)) return undefined;
  if (process.env.DATABASE_SSL_CA) {
    const caPath = path.resolve(__dirname, '../..', process.env.DATABASE_SSL_CA);
    return { rejectUnauthorized: true, ca: fs.readFileSync(caPath, 'utf8') };
  }
  return { rejectUnauthorized: false }; // encrypted; certificate not verified
}

function urlFromEnv(varName) {
  const url = process.env[varName];
  if (!url) throw new Error(`Environment variable ${varName} is empty.`);
  return url;
}

async function connect(url) {
  const client = new Client({ connectionString: url, ssl: sslFor(url), types: RAW_TEXT_TYPES, connectionTimeoutMillis: 15000 });
  await client.connect();
  // Identical output formatting on both sides so row checksums are comparable.
  await client.query("SET TIME ZONE 'UTC'; SET DateStyle TO ISO, MDY; SET IntervalStyle TO postgres; SET extra_float_digits TO 3;");
  return client;
}

/** Strip anything that looks like a connection string from an error message. */
function safeError(err) {
  const msg = String((err && err.message) || err).replace(/postgres(ql)?:\/\/\S+/gi, '<redacted-url>');
  return err && err.code ? `[${err.code}] ${msg}` : msg;
}

const q = (ident) => `"${String(ident).replace(/"/g, '""')}"`;

async function columnsOf(client, table) {
  const { rows } = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [table]
  );
  return rows;
}

/** Row count + checksum of all ids + checksum of every full row (ordered by id). */
// Phase 2 rewrites "/uploads/<file>" to "/api/images/<owner>/<file>" on Supabase only.
const IMAGE_URL_NORMALIZE_SQL = "regexp_replace(t.image_url, '^/api/images/[^/]+/', '/uploads/')";
const normalizeImageUrl = (v) => (typeof v === 'string' ? v.replace(/^\/api\/images\/[^/]+\//, '/uploads/') : v);

/**
 * Row count + checksum of all ids + checksum of every full row (ordered by id).
 * With { normalizeImageUrl: true }, image_url is compared as the underlying file name,
 * so migrated image URLs still count as identical. Default (used by the copy script): exact.
 */
async function tableFingerprint(client, table, options = {}) {
  let rowExpr = 't::text';
  if (options.normalizeImageUrl) {
    const cols = await columnsOf(client, table);
    if (cols.some((c) => c.column_name === 'image_url')) {
      rowExpr = `ROW(${cols.map((c) => (c.column_name === 'image_url' ? IMAGE_URL_NORMALIZE_SQL : `t.${q(c.column_name)}`)).join(', ')})::text`;
    }
  }
  const { rows } = await client.query(
    `SELECT count(*)::int AS n,
            md5(coalesce(string_agg(t.id::text, ',' ORDER BY t.id), '')) AS ids,
            md5(coalesce(string_agg(${rowExpr}, E'\\n' ORDER BY t.id), '')) AS rows
     FROM public.${q(table)} t`
  );
  return { count: Number(rows[0].n), ids: rows[0].ids, rows: rows[0].rows };
}

/** Counts child rows whose single-column foreign key points at a missing parent. */
async function foreignKeyOrphans(client) {
  const { rows: fks } = await client.query(`
    SELECT con.conname, child.relname AS child_table, ca.attname AS child_col,
           parent.relname AS parent_table, pa.attname AS parent_col
    FROM pg_constraint con
    JOIN pg_class child ON child.oid = con.conrelid
    JOIN pg_class parent ON parent.oid = con.confrelid
    JOIN pg_namespace ns ON ns.oid = child.relnamespace
    JOIN pg_attribute ca ON ca.attrelid = con.conrelid AND ca.attnum = con.conkey[1]
    JOIN pg_attribute pa ON pa.attrelid = con.confrelid AND pa.attnum = con.confkey[1]
    WHERE con.contype = 'f' AND ns.nspname = 'public' AND array_length(con.conkey, 1) = 1
    ORDER BY child.relname, con.conname`);
  const results = [];
  for (const fk of fks) {
    const { rows } = await client.query(
      `SELECT count(*)::int AS n FROM public.${q(fk.child_table)} c
       WHERE c.${q(fk.child_col)} IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM public.${q(fk.parent_table)} p WHERE p.${q(fk.parent_col)} = c.${q(fk.child_col)})`
    );
    results.push({ ...fk, orphans: Number(rows[0].n) });
  }
  return results;
}

async function appliedMigrations(client) {
  const exists = await client.query("SELECT to_regclass('public.pgmigrations') AS t");
  if (!exists.rows[0].t) return [];
  const { rows } = await client.query('SELECT name FROM public.pgmigrations ORDER BY run_on, id');
  return rows.map((r) => r.name);
}

module.exports = {
  TABLES,
  q,
  isLocal,
  describe,
  urlFromEnv,
  connect,
  safeError,
  columnsOf,
  tableFingerprint,
  normalizeImageUrl,
  foreignKeyOrphans,
  appliedMigrations,
};
