#!/usr/bin/env node
/**
 * Read-only comparison of the local database and Supabase after a copy.
 *
 *   node scripts/verify-migration.js [--from=DATABASE_URL] [--to=SUPABASE_DATABASE_URL] [--samples=3]
 *
 * Checks: migrations, row counts, id sets, full-row checksums, random sample rows,
 * foreign-key integrity, and RLS / API-role privileges on the target.
 * Both connections run inside READ ONLY transactions. Prints no data values, only ids.
 * Exit code 1 if any check fails.
 */
const {
  TABLES, q, describe, urlFromEnv, connect, safeError,
  tableFingerprint, normalizeImageUrl, foreignKeyOrphans, appliedMigrations,
} = require('./lib/pg-tools');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v === undefined ? true : v];
  })
);
const FROM_VAR = args.from || 'DATABASE_URL';
const TO_VAR = args.to || 'SUPABASE_DATABASE_URL';
const SAMPLES = Number(args.samples || 3);
const RLS_TABLES = [...TABLES, 'session', 'pgmigrations'];

let failures = 0;
const report = (ok, text) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${text}`);
};

async function main() {
  const sourceUrl = urlFromEnv(FROM_VAR);
  const targetUrl = urlFromEnv(TO_VAR);
  console.log(`Source: ${describe(sourceUrl)}   Target: ${describe(targetUrl)}\n`);

  const source = await connect(sourceUrl);
  const target = await connect(targetUrl);
  try {
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await target.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');

    console.log('== Migrations');
    const sm = await appliedMigrations(source);
    const tm = await appliedMigrations(target);
    report(sm.every((m) => tm.includes(m)), `target has all ${sm.length} source migrations`);
    report(tm.includes('1700000003000_enable-row-level-security'), 'target has the RLS migration');

    console.log('\n== Tables (count / ids / full rows; image_url compared by file name)');
    for (const table of TABLES) {
      const s = await tableFingerprint(source, table, { normalizeImageUrl: true });
      const t = await tableFingerprint(target, table, { normalizeImageUrl: true });
      report(s.count === t.count && s.ids === t.ids && s.rows === t.rows,
        `${table.padEnd(20)} rows ${s.count}/${t.count}  ids ${s.ids === t.ids ? 'match' : 'DIFFER'}  rows ${s.rows === t.rows ? 'match' : 'DIFFER'}`);
    }

    console.log(`\n== Random sample records (${SAMPLES} per table, compared column by column)`);
    for (const table of TABLES) {
      const { rows: picks } = await source.query(`SELECT id FROM public.${q(table)} ORDER BY random() LIMIT $1`, [SAMPLES]);
      let same = 0;
      for (const { id } of picks) {
        const a = await source.query(`SELECT * FROM public.${q(table)} WHERE id = $1`, [id]);
        const b = await target.query(`SELECT * FROM public.${q(table)} WHERE id = $1`, [id]);
        const norm = (row) => row && JSON.stringify({ ...row, ...('image_url' in row ? { image_url: normalizeImageUrl(row.image_url) } : {}) });
        if (b.rows.length === 1 && norm(a.rows[0]) === norm(b.rows[0])) same += 1;
      }
      report(same === picks.length, `${table.padEnd(20)} ${same}/${picks.length} identical  [ids ${picks.map((p) => p.id.slice(0, 8)).join(', ') || '-'}]`);
    }

    console.log('\n== Foreign keys on target');
    for (const fk of await foreignKeyOrphans(target)) {
      report(fk.orphans === 0, `${fk.child_table}.${fk.child_col} -> ${fk.parent_table}.${fk.parent_col}: ${fk.orphans} orphans`);
    }

    console.log('\n== Row Level Security / API roles on target');
    const { rows: rls } = await target.query(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
              (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1) ORDER BY c.relname`,
      [RLS_TABLES]
    );
    for (const r of rls) {
      report(r.relrowsecurity === 't' && Number(r.policies) === 0, `${r.relname.padEnd(20)} RLS ${r.relrowsecurity === 't' ? 'on' : 'OFF'}, policies: ${r.policies}`);
    }
    report(rls.length === RLS_TABLES.length, `all ${RLS_TABLES.length} tables present on target`);

    const { rows: roles } = await target.query("SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') ORDER BY 1");
    for (const { rolname } of roles) {
      const { rows } = await target.query(
        `SELECT count(*)::int AS n FROM information_schema.role_table_grants
         WHERE table_schema = 'public' AND grantee = $1 AND table_name = ANY($2)`,
        [rolname, RLS_TABLES]
      );
      report(Number(rows[0].n) === 0, `role ${rolname}: ${rows[0].n} table privileges on PawPal tables`);
    }
  } finally {
    await source.query('ROLLBACK').catch(() => {});
    await target.query('ROLLBACK').catch(() => {});
    await source.end().catch(() => {});
    await target.end().catch(() => {});
  }

  console.log(failures ? `\n${failures} check(s) FAILED.` : '\nAll checks passed.');
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(`STOPPED: ${safeError(err)}`);
  process.exit(1);
});
