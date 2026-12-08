#!/usr/bin/env node
/**
 * Move local images (backend/uploads) into the PRIVATE Supabase bucket and point the
 * hosted database's image_url columns at the protected /api/images/... route.
 *
 *   node scripts/migrate-uploads-to-supabase.js             # migrate (safe to repeat)
 *   node scripts/migrate-uploads-to-supabase.js --dry-run   # show the plan, change nothing
 *   node scripts/migrate-uploads-to-supabase.js --rollback  # image_url back to /uploads/... (files must exist locally)
 *   Optional: --db=ENV_VAR (default SUPABASE_DATABASE_URL)
 *
 * Idempotent and non-destructive:
 *  - Local files are only read, never deleted or changed.
 *  - Objects are uploaded with upsert:false. If an object already exists, its SHA-256 is
 *    compared with the local file: identical -> reused, different -> STOP (nothing overwritten).
 *  - No storage object is ever deleted.
 *  - Every object is downloaded and hash-checked BEFORE any database row is changed.
 *  - All row updates run in one transaction; `updated_at` is not touched.
 *  - Refuses to write to a local database (the local Docker DB is never modified).
 *
 * Object keys: "<user uuid>/<file>" for images referenced by a report (reporter) or pet (owner);
 *              "legacy/<file>" for local files no record references (admin-only access).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isLocal, describe, urlFromEnv, connect, safeError } = require('./lib/pg-tools');
const storageService = require('../src/services/storage.service');
const { getSupabaseAdmin } = require('../src/config/supabase');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v === undefined ? true : v];
  })
);
const DRY_RUN = Boolean(args['dry-run']);
const ROLLBACK = Boolean(args.rollback);
const DB_VAR = args.db || 'SUPABASE_DATABASE_URL';
const IMAGE_TABLES = [
  { table: 'rescue_reports', userCol: 'reporter_id' },
  { table: 'pets', userCol: 'owner_id' },
];

class Abort extends Error {}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const short = (id) => String(id).slice(0, 8);

function localFile(file) {
  const p = path.join(storageService.UPLOAD_DIR, file);
  return fs.existsSync(p) ? p : null;
}

async function loadReferences(db) {
  const refs = [];
  for (const { table, userCol } of IMAGE_TABLES) {
    const { rows } = await db.query(
      `SELECT id, ${userCol} AS user_id, image_url FROM public.${table}
       WHERE image_url LIKE '/uploads/%' OR image_url LIKE '/api/images/%'
       ORDER BY id FOR UPDATE`
    );
    for (const r of rows) refs.push({ table, id: r.id, userId: String(r.user_id).toLowerCase(), url: r.image_url });
  }
  return refs;
}

async function uploadOrVerify(storage, key, buffer, contentType) {
  const bucket = storage.from(storageService.getBucket());
  const localHash = sha256(buffer);
  const { error } = await bucket.upload(key, buffer, { contentType, upsert: false, cacheControl: '3600' });
  let status = 'uploaded';
  if (error) {
    const exists = String(error.statusCode) === '409' || error.status === 409 || /exist/i.test(error.message || '');
    if (!exists) throw new Abort(`Upload failed for ${key}: ${error.message}`);
    status = 'already present';
  }
  const { data, error: dlErr } = await bucket.download(key);
  if (dlErr || !data) throw new Abort(`Could not read back ${key} for verification: ${dlErr && dlErr.message}`);
  const remoteHash = sha256(Buffer.from(await data.arrayBuffer()));
  if (remoteHash !== localHash) {
    throw new Abort(`Object ${key} exists but differs from the local file (sha256 mismatch). Not overwriting; stopping.`);
  }
  return status;
}

async function migrate(db) {
  const localFiles = fs.existsSync(storageService.UPLOAD_DIR)
    ? fs.readdirSync(storageService.UPLOAD_DIR).filter((f) => fs.statSync(path.join(storageService.UPLOAD_DIR, f)).isFile())
    : [];
  const ignored = localFiles.filter((f) => !storageService.isValidFilename(f) && f !== '.gitkeep');
  const refs = await loadReferences(db);

  // ---- Plan ---------------------------------------------------------------
  const problems = [];
  const objects = new Map(); // key -> file
  const updates = []; // { table, id, from, to }
  const ownerOfFile = new Map(); // file -> user id (from /uploads refs)
  const migratedFiles = new Set(); // files already referenced as /api/images/<owner>/<file>

  for (const ref of refs) {
    if (ref.url.startsWith('/api/images/')) {
      migratedFiles.add(ref.url.split('/').pop());
      continue;
    }
    const file = ref.url.slice('/uploads/'.length);
    if (!storageService.isValidFilename(file)) { problems.push(`${ref.table} ${short(ref.id)}: unexpected file name "${file}"`); continue; }
    if (!localFile(file)) { problems.push(`${ref.table} ${short(ref.id)}: local file missing: ${file}`); continue; }
    if (ownerOfFile.has(file) && ownerOfFile.get(file) !== ref.userId) {
      problems.push(`${file} is referenced by records of different users; ownership is ambiguous`);
      continue;
    }
    ownerOfFile.set(file, ref.userId);
    const key = `${ref.userId}/${file}`;
    objects.set(key, file);
    updates.push({ table: ref.table, id: ref.id, from: ref.url, to: storageService.imageUrlForKey(key) });
  }
  for (const file of localFiles.filter(storageService.isValidFilename)) {
    if (!ownerOfFile.has(file) && !migratedFiles.has(file)) objects.set(`legacy/${file}`, file);
  }
  if (problems.length) throw new Abort(`Cannot migrate safely:\n  - ${problems.join('\n  - ')}`);

  console.log(`Local files: ${localFiles.length} (${ignored.length} ignored: ${ignored.join(', ') || '-'})`);
  console.log(`Rows already on /api/images: ${refs.length - updates.length}`);
  console.log(`Rows to update: ${updates.length}`);
  console.log(`Objects to ensure in bucket: ${objects.size}`);
  for (const [key, file] of objects) console.log(`  ${key.startsWith('legacy/') ? 'legacy (admin-only)' : `owner ${short(key)}       `}  ${file}`);
  for (const u of updates) console.log(`  ${u.table} ${short(u.id)}: ${u.from} -> /api/images/${short(u.to.split('/')[3])}.../${u.to.split('/').pop()}`);

  if (DRY_RUN) {
    const { data: bucket } = await getSupabaseAdmin().storage.getBucket(storageService.getBucket());
    console.log(`\nBucket "${storageService.getBucket()}": ${bucket ? (bucket.public ? 'exists (PUBLIC!)' : 'exists (private)') : 'does not exist yet (will be created private)'}`);
    console.log('DRY RUN: nothing uploaded, no rows changed.');
    return false;
  }

  // ---- Bucket + objects (verified before touching the database) -----------
  const { created } = await storageService.ensurePrivateBucket();
  console.log(`\nBucket "${storageService.getBucket()}": ${created ? 'created (private)' : 'exists (private), settings enforced'}`);
  const storage = getSupabaseAdmin().storage;
  for (const [key, file] of objects) {
    const buffer = fs.readFileSync(localFile(file));
    const status = await uploadOrVerify(storage, key, buffer, storageService.mimeForFilename(file));
    console.log(`  ${status.padEnd(16)} sha256 verified  ${key.startsWith('legacy/') ? 'legacy' : short(key)}/${file}`);
  }

  // ---- Database rows (single transaction) ---------------------------------
  for (const u of updates) {
    const res = await db.query(`UPDATE public.${u.table} SET image_url = $1 WHERE id = $2 AND image_url = $3`, [u.to, u.id, u.from]);
    if (res.rowCount !== 1) throw new Abort(`Row ${u.table} ${short(u.id)} changed during migration; rolling back.`);
  }
  console.log(`Rows updated: ${updates.length}`);
  return true;
}

async function rollback(db) {
  const refs = (await loadReferences(db)).filter((r) => r.url.startsWith('/api/images/'));
  const missing = [];
  let changed = 0;
  for (const ref of refs) {
    const file = ref.url.split('/').pop();
    if (!storageService.isValidFilename(file) || !localFile(file)) { missing.push(`${ref.table} ${short(ref.id)}: ${file}`); continue; }
    const res = await db.query(`UPDATE public.${ref.table} SET image_url = $1 WHERE id = $2 AND image_url = $3`, [`/uploads/${file}`, ref.id, ref.url]);
    changed += res.rowCount;
  }
  console.log(`Rows pointed back to /uploads: ${changed}`);
  if (missing.length) console.log(`Left unchanged (no local copy; image only exists in Supabase):\n  - ${missing.join('\n  - ')}`);
  return !DRY_RUN;
}

async function main() {
  const dbUrl = urlFromEnv(DB_VAR);
  if (isLocal(dbUrl)) throw new Abort('Refusing to modify a local database. This script only updates the hosted database.');
  console.log(`Database: ${describe(dbUrl)} (${DB_VAR})   Bucket: ${storageService.getBucket()}`);
  console.log(`Mode: ${ROLLBACK ? 'ROLLBACK' : 'MIGRATE'}${DRY_RUN ? ' (dry run)' : ''}\n`);

  const db = await connect(dbUrl);
  try {
    await db.query('BEGIN');
    const commit = ROLLBACK ? await rollback(db) : await migrate(db);
    await db.query(commit ? 'COMMIT' : 'ROLLBACK');
    console.log(commit ? '\nCOMMITTED.' : '\nNo database changes kept.');
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await db.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(`\nSTOPPED: ${err instanceof Abort ? err.message : safeError(err)}`);
  console.error('No database rows were changed. No files or storage objects were deleted.');
  process.exit(1);
});
