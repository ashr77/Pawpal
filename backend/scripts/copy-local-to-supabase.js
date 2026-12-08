#!/usr/bin/env node
/**
 * Copy all PawPal application data from the local database to Supabase.
 *
 *   node scripts/copy-local-to-supabase.js            # copy into EMPTY tables, verify, commit
 *   node scripts/copy-local-to-supabase.js --dry-run  # same, then ROLL BACK (nothing kept)
 *
 *   Final re-sync (replace existing target data, atomically):
 *   node scripts/copy-local-to-supabase.js --replace --expect=users:12,clinics:6,rescue_reports:19,rescue_updates:59,help_offers:11,pets:2,pet_health_records:5,session:0
 *   (add --dry-run to rehearse; the TRUNCATE is rolled back too)
 *
 * Optional: --from=ENV_VAR (default DATABASE_URL), --to=ENV_VAR (default SUPABASE_DATABASE_URL)
 *
 * Safety:
 *  - The source is read inside a READ ONLY, REPEATABLE READ transaction (consistent snapshot, no writes).
 *  - The target must already have the schema (run the migrations first).
 *  - The target can never be a local database (protects local Docker data).
 *  - Without --replace the target tables must be EMPTY.
 *  - With --replace, ONE transaction: lock the target tables, check their row counts equal --expect
 *    (all 8 tables required), TRUNCATE users, clinics, session CASCADE, copy, verify. Any mismatch,
 *    error or failed check rolls back everything, so the target keeps its previous data.
 *  - Before COMMIT, every table's row count, id set and full-row checksum is compared with the
 *    source, and foreign keys are checked.
 *  - The `session` and `pgmigrations` tables are not copied.
 */
const {
  TABLES, q, isLocal, describe, urlFromEnv, connect, safeError,
  columnsOf, tableFingerprint, foreignKeyOrphans, appliedMigrations,
} = require('./lib/pg-tools');

// Tables emptied by --replace (CASCADE reaches every other app table) and checked against --expect.
const REPLACE_TRUNCATE = ['users', 'clinics', 'session'];
const REPLACE_TABLES = [...TABLES, 'session'];

class Abort extends Error {}

function parseArgs(argv) {
  return Object.fromEntries(
    argv.map((a) => {
      const [k, ...v] = a.replace(/^--/, '').split('=');
      return [k, v.length ? v.join('=') : true];
    })
  );
}

/** "--expect=users:12,clinics:6,..." -> { users: 12, ... }; all 8 tables required. */
function parseExpect(value) {
  if (!value || value === true) throw new Abort(`--replace requires --expect=<table>:<rows> for all of: ${REPLACE_TABLES.join(', ')}`);
  const expect = {};
  for (const part of String(value).split(',')) {
    const [table, rows] = part.split(':');
    if (!REPLACE_TABLES.includes(table) || !/^\d+$/.test(rows || '')) throw new Abort(`Invalid --expect entry "${part}".`);
    expect[table] = Number(rows);
  }
  const missing = REPLACE_TABLES.filter((t) => !(t in expect));
  if (missing.length) throw new Abort(`--expect is missing: ${missing.join(', ')}`);
  return expect;
}

/**
 * Core copy. The CLI below adds the environment-variable and local-target safety checks;
 * `allowLocalTarget` exists only for automated tests against throwaway databases.
 */
async function run({ sourceUrl, targetUrl, dryRun = false, replace = false, expect = null, allowLocalTarget = false, log = console.log }) {
  if (sourceUrl === targetUrl) throw new Abort('Source and target point to the same database.');
  if (isLocal(targetUrl) && !allowLocalTarget) throw new Abort('Refusing to write into a local database. This script only writes to the hosted target.');
  if (replace && !expect) throw new Abort('--replace requires --expect.');

  const source = await connect(sourceUrl);
  const target = await connect(targetUrl);
  let targetTxOpen = false;

  try {
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');

    // ---- Preflight (read-only) ----------------------------------------------
    const srcMigrations = await appliedMigrations(source);
    const tgtMigrations = await appliedMigrations(target);
    const missing = srcMigrations.filter((m) => !tgtMigrations.includes(m));
    if (missing.length) throw new Abort(`Target is missing migrations: ${missing.join(', ')}. Run the migrations first.`);
    log(`Preflight: target has all ${srcMigrations.length} source migrations (+${tgtMigrations.length - srcMigrations.length} newer).`);

    const plan = [];
    for (const table of TABLES) {
      const srcCols = await columnsOf(source, table);
      const tgtCols = await columnsOf(target, table);
      const sig = (cols) => cols.map((c) => `${c.column_name}:${c.data_type}`).join(',');
      if (!srcCols.length) throw new Abort(`Source table "${table}" not found.`);
      if (sig(srcCols) !== sig(tgtCols)) throw new Abort(`Column mismatch for "${table}" between source and target.`);
      if (!replace) {
        const { rows } = await target.query(`SELECT count(*)::int AS n FROM public.${q(table)}`);
        if (Number(rows[0].n) !== 0) throw new Abort(`Target table "${table}" is not empty (${rows[0].n} rows). Stopping without changes.`);
      }
      plan.push({ table, columns: srcCols.map((c) => c.column_name) });
    }
    log(replace ? 'Preflight: all 7 target tables exist and columns match.\n' : 'Preflight: all 7 target tables exist, columns match, and are empty.\n');

    // ---- Single target transaction -------------------------------------------
    await target.query('BEGIN');
    targetTxOpen = true;

    if (replace) {
      // Lock first so nothing can change between the count check and the TRUNCATE.
      await target.query(`LOCK TABLE ${REPLACE_TABLES.map((t) => `public.${q(t)}`).join(', ')} IN ACCESS EXCLUSIVE MODE`);
      let countsOk = true;
      for (const table of REPLACE_TABLES) {
        const { rows } = await target.query(`SELECT count(*)::int AS n FROM public.${q(table)}`);
        const actual = Number(rows[0].n);
        const ok = actual === expect[table];
        countsOk = countsOk && ok;
        log(`${ok ? 'OK  ' : 'FAIL'} target ${table.padEnd(20)} ${actual} rows (expected ${expect[table]})`);
      }
      if (!countsOk) throw new Abort('Target row counts differ from --expect. Nothing was changed.');

      await target.query(`TRUNCATE TABLE ${REPLACE_TRUNCATE.map((t) => `public.${q(t)}`).join(', ')} CASCADE`);
      for (const table of REPLACE_TABLES) {
        const { rows } = await target.query(`SELECT count(*)::int AS n FROM public.${q(table)}`);
        if (Number(rows[0].n) !== 0) throw new Abort(`TRUNCATE did not empty "${table}". Rolling back.`);
      }
      log(`Emptied (inside the transaction): ${REPLACE_TABLES.join(', ')}\n`);
    }

    for (const { table, columns } of plan) {
      const colList = columns.map(q).join(', ');
      const { rows } = await source.query(`SELECT ${colList} FROM public.${q(table)} ORDER BY id`);

      const batchSize = Math.max(1, Math.floor(60000 / columns.length));
      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        const params = [];
        const tuples = batch.map((row) => {
          const ph = columns.map((c) => {
            params.push(row[c]);
            return `$${params.length}`;
          });
          return `(${ph.join(', ')})`;
        });
        await target.query(`INSERT INTO public.${q(table)} (${colList}) VALUES ${tuples.join(', ')}`, params);
      }
      log(`Copied ${String(rows.length).padStart(4)} rows -> ${table}`);
    }

    // ---- Verify before commit ----------------------------------------------
    log('\nVerifying inside the transaction...');
    let ok = true;
    for (const { table } of plan) {
      const s = await tableFingerprint(source, table);
      const t = await tableFingerprint(target, table);
      const same = s.count === t.count && s.ids === t.ids && s.rows === t.rows;
      ok = ok && same;
      log(`${same ? 'OK  ' : 'FAIL'} ${table.padEnd(20)} rows ${s.count}/${t.count}  ids ${s.ids === t.ids ? 'match' : 'DIFFER'}  full-row checksum ${s.rows === t.rows ? 'match' : 'DIFFER'}`);
    }
    for (const fk of await foreignKeyOrphans(target)) {
      ok = ok && fk.orphans === 0;
      log(`${fk.orphans === 0 ? 'OK  ' : 'FAIL'} FK ${fk.child_table}.${fk.child_col} -> ${fk.parent_table}.${fk.parent_col}: ${fk.orphans} orphans`);
    }

    if (!ok) throw new Abort('Verification failed. Rolling back; the target keeps its previous data.');

    if (dryRun) {
      await target.query('ROLLBACK');
      targetTxOpen = false;
      log('\nDRY RUN complete: all checks passed, transaction ROLLED BACK (target unchanged).');
      return { committed: false };
    }
    await target.query('COMMIT');
    targetTxOpen = false;
    log('\nCOMMITTED: all checks passed.');
    return { committed: true };
  } finally {
    if (targetTxOpen) await target.query('ROLLBACK').catch(() => {});
    await source.query('ROLLBACK').catch(() => {});
    await source.end().catch(() => {});
    await target.end().catch(() => {});
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const fromVar = args.from || 'DATABASE_URL';
  const toVar = args.to || 'SUPABASE_DATABASE_URL';
  const replace = Boolean(args.replace);
  const expect = replace ? parseExpect(args.expect) : null;
  const dryRun = Boolean(args['dry-run']);
  const sourceUrl = urlFromEnv(fromVar);
  const targetUrl = urlFromEnv(toVar);

  console.log(`Source: ${describe(sourceUrl)} (${fromVar})`);
  console.log(`Target: ${describe(targetUrl)} (${toVar})`);
  console.log(`Mode:   ${replace ? 'REPLACE target data' : 'COPY into empty tables'}${dryRun ? ' (DRY RUN: transaction will be rolled back)' : ' (committed only if all checks pass)'}\n`);

  await run({ sourceUrl, targetUrl, dryRun, replace, expect });
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`\nSTOPPED: ${err instanceof Abort ? err.message : safeError(err)}`);
    console.error('No data was committed to the target.');
    process.exit(1);
  });
}

module.exports = { run, parseExpect, Abort, REPLACE_TABLES };
