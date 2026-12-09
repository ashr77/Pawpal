#!/usr/bin/env node
/**
 * Apply database/migrations to the Supabase database (SUPABASE_DATABASE_URL) over SSL.
 *
 *   npm run db:migrate:supabase            # up (only applies migrations not yet run)
 *   node scripts/migrate-supabase.js --dry-run
 *
 * If DATABASE_SSL_CA is set (e.g. certs/supabase-ca.crt), the server certificate is
 * fully verified; otherwise the connection is encrypted but unverified (warning shown).
 * Same migrations folder and tracking table (pgmigrations) as `npm run db:migrate`.
 * Only "up" is supported here; never runs against a local database.
 */
const fs = require('fs');
const path = require('path');
const { runner } = require('node-pg-migrate');
const { isLocal, urlFromEnv, safeError } = require('./lib/pg-tools');

async function main() {
  const connectionString = urlFromEnv('SUPABASE_DATABASE_URL');
  if (isLocal(connectionString)) throw new Error('SUPABASE_DATABASE_URL points to a local database. Use `npm run db:migrate` instead.');

  let ssl;
  if (process.env.DATABASE_SSL_CA) {
    ssl = { rejectUnauthorized: true, ca: fs.readFileSync(path.resolve(__dirname, '..', process.env.DATABASE_SSL_CA), 'utf8') };
    console.log('SSL: certificate verified against DATABASE_SSL_CA');
  } else {
    ssl = { rejectUnauthorized: false };
    console.warn('SSL: encrypted but NOT verified (set DATABASE_SSL_CA to verify)');
  }

  const applied = await runner({
    databaseUrl: { connectionString, ssl },
    dir: path.join(__dirname, '../../database/migrations'),
    direction: 'up',
    migrationsTable: 'pgmigrations',
    count: Infinity,
    dryRun: process.argv.includes('--dry-run'),
    log: () => {}, // keep output to the summary below (no connection details)
  });
  const dry = process.argv.includes('--dry-run');
  const names = applied.map((m) => m.name).join(', ');
  // In --dry-run mode nothing is executed: the migration SQL and the pgmigrations insert are skipped.
  if (!applied.length) console.log('No new migrations. Database is up to date.');
  else console.log(dry ? `DRY RUN (nothing changed). Would apply: ${names}` : `Applied: ${names}`);
}

main().catch((err) => {
  console.error(`Migration failed: ${safeError(err)}`);
  process.exit(1);
});
