#!/usr/bin/env node
/**
 * Import PawPal users into Supabase Auth with the SAME user id and the SAME bcrypt hash,
 * and check that users already in Supabase Auth still have the SAME hash as in PawPal.
 *
 *   node scripts/import-users-to-supabase-auth.js --email=demo@pawpal.com           # dry run, one user
 *   node scripts/import-users-to-supabase-auth.js --email=demo@pawpal.com --apply   # import one user
 *   node scripts/import-users-to-supabase-auth.js --all                             # dry run / pre-check, everyone
 *   node scripts/import-users-to-supabase-auth.js --all --apply                     # import everyone
 *   Optional: --db=ENV_VAR  (where to read public.users; default SUPABASE_DATABASE_URL;
 *             use --db=DATABASE_URL to pre-check the local database before the final sync)
 *   Optional login proof: set IMPORT_TEST_PASSWORD in the environment (never on the command line)
 *             together with --email --apply to sign in once with that password after import.
 *
 * Safety:
 *  - Reads public.users in a READ ONLY transaction. Never changes PawPal tables.
 *  - Never updates or deletes an existing Supabase Auth user. Only creates missing ones.
 *  - The whole plan is checked BEFORE anything is written. With --apply, the script STOPS
 *    WITHOUT IMPORTING ANYONE if any of these exist:
 *      password hash mismatch   same id + email in Supabase Auth, but a different bcrypt hash
 *                               (e.g. password changed in PawPal after the import)
 *      email conflict           email used in Supabase Auth by a DIFFERENT user id
 *      invalid hash             PawPal hash is not a bcrypt hash
 *    Resolve them first (docs/SUPABASE.md, "Password hash mismatches").
 *  - Output shows user ids only: never emails, passwords or hashes.
 *  - With --all, Supabase Auth users that have no PawPal user in the source are listed (not deleted).
 *  - Only id, email, bcrypt hash and email_confirm are sent. Roles stay in public.users.
 *  - After import, each user is verified in auth.users: id, email, confirmed, and
 *    encrypted_password byte-identical to the PawPal hash (compared, never printed).
 */
const { describe, urlFromEnv, connect, safeError } = require('./lib/pg-tools');
const { getSupabaseAdmin, createSupabaseAnonClient } = require('../src/config/supabase');
const { isAlreadyExists } = require('../src/services/auth.service');

const ALLOWED_ARGS = ['email', 'all', 'apply', 'db'];
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : true];
  })
);
const APPLY = Boolean(args.apply);
const DB_VAR = args.db || 'SUPABASE_DATABASE_URL';
const BCRYPT_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const short = (id) => String(id).slice(0, 8);

class Abort extends Error {}

async function listAuthUsersByEmail(admin) {
  const byEmail = new Map();
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Abort(`Could not list Supabase Auth users: ${error.message}`);
    for (const u of data.users) if (u.email) byEmail.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 1000) break;
  }
  return byEmail;
}

async function authUsersById(authDb, ids) {
  const { rows } = await authDb.query(
    `SELECT id, lower(email) AS email, encrypted_password, email_confirmed_at IS NOT NULL AS confirmed,
            coalesce(raw_user_meta_data ? 'role', false) OR coalesce(raw_app_meta_data ? 'role', false) AS has_role_metadata
     FROM auth.users WHERE id = ANY($1::uuid[])`,
    [ids]
  );
  return new Map(rows.map((r) => [r.id, r]));
}

async function main() {
  const unknown = Object.keys(args).filter((k) => !ALLOWED_ARGS.includes(k));
  if (unknown.length) throw new Abort(`Unknown option(s): ${unknown.map((k) => `--${k}`).join(', ')}`);
  if (!args.email && !args.all) throw new Abort('Choose --email=<address> (one user) or --all.');
  if (args.email && args.all) throw new Abort('Use either --email or --all, not both.');

  const source = await connect(urlFromEnv(DB_VAR));
  const authDb = await connect(urlFromEnv('SUPABASE_DATABASE_URL')); // reads auth.users
  const admin = getSupabaseAdmin();
  console.log(`Users read from: ${describe(urlFromEnv(DB_VAR))} (${DB_VAR})`);
  console.log(`Mode: ${APPLY ? 'IMPORT' : 'DRY RUN / CHECK (add --apply to import)'}${args.email ? ', single user' : ', all users'}\n`);

  let problems = 0;
  try {
    await source.query('BEGIN READ ONLY');
    const { rows: users } = await source.query(
      `SELECT id, lower(email) AS email, password_hash, role FROM public.users
       ${args.email ? 'WHERE lower(email) = lower($1)' : ''} ORDER BY created_at, id`,
      args.email ? [args.email] : []
    );
    if (!users.length) throw new Abort(args.email ? 'No PawPal user with that email.' : 'No users found.');

    // ---- Plan (read-only) ---------------------------------------------------
    const authByEmail = await listAuthUsersByEmail(admin);
    const before = await authUsersById(authDb, users.map((u) => u.id));
    const plan = users.map((u) => {
      if (!BCRYPT_RE.test(u.password_hash || '')) return { u, kind: 'invalid', note: 'INVALID: PawPal hash is not a bcrypt hash' };
      const idForEmail = authByEmail.get(u.email);
      if (idForEmail && idForEmail !== u.id) return { u, kind: 'conflict', note: `CONFLICT: email used by Supabase Auth user ${short(idForEmail)} (different id)` };
      const a = before.get(u.id);
      if (a) {
        return a.encrypted_password === u.password_hash
          ? { u, kind: 'in_sync', note: 'already imported' }
          : { u, kind: 'mismatch', note: 'PASSWORD HASH MISMATCH' };
      }
      return { u, kind: 'missing', note: APPLY ? 'to import' : 'would import' };
    });
    const byKind = (k) => plan.filter((p) => p.kind === k);
    const blocking = [...byKind('mismatch'), ...byKind('conflict'), ...byKind('invalid')];

    // ---- Import (only if nothing is blocking) --------------------------------
    if (APPLY && blocking.length) {
      problems += blocking.length;
    } else if (APPLY) {
      for (const p of byKind('missing')) {
        const { error } = await admin.auth.admin.createUser({
          id: p.u.id,
          email: p.u.email,
          password_hash: p.u.password_hash,
          email_confirm: true,
        });
        if (error && !isAlreadyExists(error)) {
          problems += 1;
          p.note = `FAILED: ${error.message}`;
        } else {
          p.note = 'imported';
        }
      }
    } else {
      problems += blocking.length;
    }

    // ---- Verify against auth.users (hashes compared, never printed) --------
    const after = await authUsersById(authDb, users.map((u) => u.id));
    console.log('user      role   result                     verification');
    for (const p of plan) {
      const a = after.get(p.u.id);
      let verification = '-';
      if (a && p.kind !== 'conflict') {
        const checks = {
          'same email': a.email === p.u.email,
          'confirmed': a.confirmed === 't',
          'same bcrypt hash': a.encrypted_password === p.u.password_hash,
          'no role metadata': a.has_role_metadata !== 't',
        };
        const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
        verification = bad.length ? `MISMATCH: ${bad.join(', ')}` : 'verified (id, email, confirmed, hash)';
        if (bad.length && p.kind !== 'mismatch') problems += 1; // mismatches are already counted
      } else if (APPLY && p.note === 'imported') {
        problems += 1;
        verification = 'MISSING in auth.users';
      }
      console.log(`${short(p.u.id)}  ${p.u.role.padEnd(5)}  ${p.note.padEnd(26)} ${verification}`);
    }

    // ---- Summary (ids only) -----------------------------------------------------
    const ids = (list) => (list.length ? ` [${list.map((p) => short(p.u.id)).join(', ')}]` : '');
    const inSync = plan.filter((p) => {
      const a = after.get(p.u.id);
      return a && p.kind !== 'conflict' && a.encrypted_password === p.u.password_hash && a.email === p.u.email;
    });
    console.log('\nSummary');
    console.log(`  PawPal users checked:                      ${plan.length}`);
    console.log(`  In Supabase Auth with identical hash:      ${inSync.length}`);
    console.log(`  Not yet in Supabase Auth:                  ${plan.filter((p) => !after.get(p.u.id) && p.kind === 'missing').length}`);
    console.log(`  Password hash mismatches:                  ${byKind('mismatch').length}${ids(byKind('mismatch'))}`);
    console.log(`  Email conflicts (different id):            ${byKind('conflict').length}${ids(byKind('conflict'))}`);
    console.log(`  Invalid PawPal hashes:                     ${byKind('invalid').length}${ids(byKind('invalid'))}`);
    if (args.all) {
      const sourceIds = new Set(users.map((u) => u.id));
      const extra = [...authByEmail.values()].filter((id) => !sourceIds.has(id));
      console.log(`  Supabase Auth users with no PawPal user:   ${extra.length}${extra.length ? ` [${extra.map(short).join(', ')}] (not deleted; review manually)` : ''}`);
    }

    if (blocking.length) {
      console.log(`\nSTOP: ${blocking.length} account(s) need attention${APPLY ? '; NOTHING was imported' : ''}. Do not switch AUTH_PROVIDER to supabase until resolved.`);
      console.log('      See docs/SUPABASE.md, "Password hash mismatches".');
    } else if (inSync.length === plan.length) {
      console.log(`\nAll ${plan.length} checked users are in Supabase Auth with identical password hashes.`);
    } else {
      console.log(`\nNo mismatches. ${plan.length - inSync.length} user(s) not yet in Supabase Auth${APPLY ? '' : ' (run with --apply to import)'}.`);
    }

    // ---- Optional real sign-in proof for a single user ---------------------
    if (APPLY && args.email && !blocking.length && process.env.IMPORT_TEST_PASSWORD) {
      const client = createSupabaseAnonClient();
      const { data, error } = await client.auth.signInWithPassword({ email: users[0].email, password: process.env.IMPORT_TEST_PASSWORD });
      const okLogin = !error && data.user && data.user.id === users[0].id;
      if (okLogin) await client.auth.signOut({ scope: 'local' }).catch(() => {});
      if (!okLogin) problems += 1;
      console.log(`\nSign-in with the given password via Supabase Auth: ${okLogin ? 'OK (same id returned; session revoked)' : `FAILED${error ? ` (${error.status} ${error.code || ''})` : ''}`}`);
      const wrong = await createSupabaseAnonClient().auth.signInWithPassword({ email: users[0].email, password: `${process.env.IMPORT_TEST_PASSWORD}-wrong` });
      if (!wrong.error) problems += 1;
      console.log(`Sign-in with a WRONG password: ${wrong.error ? `rejected (${wrong.error.status})` : 'ACCEPTED (problem!)'}`);
    }
  } finally {
    await source.query('ROLLBACK').catch(() => {});
    await source.end().catch(() => {});
    await authDb.end().catch(() => {});
  }

  console.log(problems ? `\n${problems} problem(s). Exit code 1.` : '\nAll checks passed.');
  process.exit(problems ? 1 : 0);
}

main().catch((err) => {
  console.error(`\nSTOPPED: ${err instanceof Abort ? err.message : safeError(err)}`);
  process.exit(1);
});
