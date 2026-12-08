/**
 * Credential handling for PawPal, selected by AUTH_PROVIDER (read on every call):
 *
 *   local    (default) -> bcrypt hashes in public.users (original behaviour, unchanged)
 *   supabase           -> passwords checked/stored by Supabase Auth
 *
 * In BOTH modes PawPal keeps its own express-session cookie, the same user ids, and roles
 * from public.users.role. Supabase user/app metadata is never used for authorization.
 *
 * Supabase mode safety:
 *  - Same UUID in auth.users and public.users; a mismatch is always denied.
 *  - Transition: public.users.password_hash is kept up to date (dual write), so switching
 *    back to AUTH_PROVIDER=local keeps every password working.
 *  - Users not yet in Supabase Auth are imported on their first successful login
 *    (bcrypt verified locally, then created with the SAME id and the SAME bcrypt hash).
 *  - Registration and password changes are all-or-nothing across both systems.
 *  - If Supabase is unreachable: fail closed with 503 (no silent fallback to local hashes).
 *  - Supabase sessions created during login checks are revoked immediately.
 *  - Never logs passwords, hashes, tokens or keys.
 */
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../config/db');
const { getSupabaseAdmin, createSupabaseAnonClient } = require('../config/supabase');

const SALT_ROUNDS = 10;

class AuthServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'AuthServiceError';
    this.status = status;
  }
}

const unavailable = () =>
  new AuthServiceError(503, 'Authentication service is temporarily unavailable. Please try again shortly.');
const emailTaken = () => new AuthServiceError(409, 'An account with this email address already exists.');

function getAuthProvider() {
  const provider = String(process.env.AUTH_PROVIDER || 'local').trim().toLowerCase();
  if (provider !== 'local' && provider !== 'supabase') {
    throw new Error(`Unknown AUTH_PROVIDER "${provider}" (expected "local" or "supabase").`);
  }
  return provider;
}

/** Network failures, timeouts and 5xx from Supabase. */
function isOutage(error) {
  if (!error) return false;
  return error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500;
}

function isAlreadyExists(error) {
  return Boolean(error) && (error.status === 422 || error.status === 409) &&
    /exist|registered/i.test(`${error.code || ''} ${error.message || ''}`);
}

function toPublicUser(row) {
  return { id: row.id, name: row.name, email: row.email, role: row.role, phone: row.phone, area: row.area };
}

async function findUserByEmail(email) {
  const result = await db.query(
    'SELECT id, name, email, password_hash, phone, area, role FROM users WHERE LOWER(email) = LOWER($1);',
    [email]
  );
  return result.rows[0] || null;
}

// ---------------------------------------------------------------------------
// Supabase helpers
// ---------------------------------------------------------------------------

/** Check email+password with Supabase Auth. Returns the auth user id, or null if rejected. */
async function supabaseCheckPassword(email, password) {
  const client = createSupabaseAnonClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) {
      throw new AuthServiceError(429, 'Too many login attempts. Please wait a moment and try again.');
    }
    if (isOutage(error)) throw unavailable();
    return null; // invalid credentials (or account not usable)
  }
  // PawPal does not use Supabase sessions; revoke the one just created.
  await client.auth.signOut({ scope: 'local' }).catch(() => {});
  return data && data.user ? data.user.id : null;
}

async function getAuthUserById(id) {
  const { data, error } = await getSupabaseAdmin().auth.admin.getUserById(id);
  if (error) {
    if (error.status === 404 || error.code === 'user_not_found') return null;
    throw unavailable();
  }
  return data ? data.user : null;
}

/** Create the Supabase Auth user with the SAME id and the SAME bcrypt hash. */
async function importToSupabaseAuth(user) {
  const { error } = await getSupabaseAdmin().auth.admin.createUser({
    id: user.id,
    email: user.email,
    password_hash: user.password_hash,
    email_confirm: true,
  });
  if (!error) return 'created';
  if (isAlreadyExists(error)) return 'exists';
  if (isOutage(error)) throw unavailable();
  throw new AuthServiceError(500, 'Could not prepare this account for sign-in. Please contact support.');
}

/**
 * Supabase-mode credential check for a known PawPal user (row from public.users).
 * Returns true if the password is correct.
 */
async function verifyWithSupabase(user, password) {
  const authUserId = await supabaseCheckPassword(user.email, password);
  if (authUserId) {
    if (String(authUserId).toLowerCase() !== String(user.id).toLowerCase()) {
      console.warn('[auth] Supabase Auth id does not match the PawPal user id for this email; sign-in denied.');
      return false;
    }
    return true;
  }

  // Rejected by Supabase. If the account exists there, the password is simply wrong.
  if (await getAuthUserById(user.id)) return false;

  // Not migrated yet: check the existing PawPal bcrypt hash, then import (same id + hash).
  if (!(await bcrypt.compare(password, user.password_hash))) return false;
  const outcome = await importToSupabaseAuth(user);
  if (outcome === 'exists' && !(await getAuthUserById(user.id))) {
    console.warn('[auth] Email already registered in Supabase Auth under a different id; run the import script to resolve.');
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Returns the public user object for valid credentials, otherwise null. */
async function verifyCredentials(email, password) {
  const user = await findUserByEmail(email);
  if (!user) return null;

  const valid = getAuthProvider() === 'supabase'
    ? await verifyWithSupabase(user, password)
    : await bcrypt.compare(password, user.password_hash);

  return valid ? toPublicUser(user) : null;
}

/** Creates a user. Throws AuthServiceError(409) if the email is taken. */
async function registerUser({ name, email, password, phone, area }) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const insertSql = `INSERT INTO users (id, name, email, password_hash, phone, area, role)
       VALUES ($1, $2, LOWER($3), $4, $5, $6, 'USER')
       RETURNING id, name, email, phone, area, role, created_at;`;

  if (getAuthProvider() === 'local') {
    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, phone, area, role)
       VALUES ($1, LOWER($2), $3, $4, $5, 'USER')
       RETURNING id, name, email, phone, area, role, created_at;`,
      [name, email, passwordHash, phone || '', area || '']
    );
    return result.rows[0];
  }

  // Supabase: PawPal row and Supabase Auth user share one id; both succeed or neither is kept.
  const id = crypto.randomUUID();
  const client = await db.pool.connect();
  let authCreated = false;
  try {
    await client.query('BEGIN');
    const result = await client.query(insertSql, [id, name, email, passwordHash, phone || '', area || '']);

    const { error } = await getSupabaseAdmin().auth.admin.createUser({
      id,
      email: String(email).toLowerCase(),
      password,
      email_confirm: true,
    });
    if (error) {
      if (isAlreadyExists(error)) throw emailTaken();
      if (isOutage(error)) throw unavailable();
      if (error.status === 422 || error.status === 400) {
        throw new AuthServiceError(400, error.message || 'Password does not meet the security requirements.');
      }
      throw new AuthServiceError(500, 'Could not create the account. Please try again.');
    }
    authCreated = true;

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (authCreated) {
      // PawPal row was not saved: remove the Supabase user we just created.
      const { error } = await getSupabaseAdmin().auth.admin.deleteUser(id).catch((e) => ({ error: e }));
      if (error) console.error(`[auth] Manual cleanup needed: Supabase Auth user ${id} has no PawPal profile.`);
    }
    if (err && err.code === '23505') throw emailTaken();
    throw err;
  } finally {
    client.release();
  }
}

/** Returns 'ok', 'invalid_current' or 'not_found'. */
async function changePassword(userId, currentPassword, newPassword) {
  const { rows } = await db.query('SELECT id, name, email, password_hash, phone, area, role FROM users WHERE id = $1;', [userId]);
  const user = rows[0];
  if (!user) return 'not_found';

  const newHash = () => bcrypt.hash(newPassword, SALT_ROUNDS);

  if (getAuthProvider() === 'local') {
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) return 'invalid_current';
    await db.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2;', [await newHash(), userId]);
    return 'ok';
  }

  if (!(await verifyWithSupabase(user, currentPassword))) return 'invalid_current';

  const hash = await newHash();
  const client = await db.pool.connect();
  let authUpdated = false;
  try {
    await client.query('BEGIN');
    await client.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2;', [hash, userId]);

    const { error } = await getSupabaseAdmin().auth.admin.updateUserById(userId, { password: newPassword });
    if (error) {
      if (isOutage(error)) throw unavailable();
      if (error.status === 422 || error.status === 400) {
        throw new AuthServiceError(400, error.message || 'New password does not meet the security requirements.');
      }
      throw new AuthServiceError(500, 'Could not update the password. Please try again.');
    }
    authUpdated = true;

    await client.query('COMMIT');
    return 'ok';
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (authUpdated) {
      // Local hash not saved: put the Supabase password back to the current one.
      const { error } = await getSupabaseAdmin().auth.admin.updateUserById(userId, { password: currentPassword }).catch((e) => ({ error: e }));
      if (error) console.error(`[auth] Manual follow-up needed: password for user ${userId} differs between PawPal and Supabase Auth.`);
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  AuthServiceError,
  getAuthProvider,
  verifyCredentials,
  registerUser,
  changePassword,
  // exported for the import script and tests
  importToSupabaseAuth,
  getAuthUserById,
  isAlreadyExists,
};
