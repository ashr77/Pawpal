/**
 * In-memory stand-in for Supabase Auth (admin API + anon sign-in), mirroring the real
 * error shapes observed from supabase-js: 400 invalid_credentials, 404 user_not_found,
 * 422 email_exists, retryable fetch errors (status 0) for outages, 429 for rate limits.
 */
const crypto = require('crypto');
const bcrypt = require('bcrypt');

function createMockSupabaseAuth() {
  const users = new Map(); // id -> { id, email, hash, user_metadata }
  const calls = { createUser: [], updateUserById: [], deleteUser: [], signIn: [], signOut: 0 };
  let failure = null; // { op: 'createUser'|'updateUserById'|'getUserById'|'signIn'|'all', kind: 'outage'|'rateLimit' }

  const failing = (op) => failure && (failure.op === op || failure.op === 'all');
  const outageError = () => ({ name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' });
  const failResult = () =>
    failure.kind === 'rateLimit'
      ? { status: 429, code: 'over_request_rate_limit', message: 'Request rate limit reached' }
      : outageError();
  const byEmail = (email) => [...users.values()].find((u) => u.email === String(email).toLowerCase());

  const admin = {
    auth: {
      admin: {
        async createUser(params) {
          calls.createUser.push({
            id: params.id,
            email: params.email,
            email_confirm: params.email_confirm,
            hasPassword: Boolean(params.password),
            hasPasswordHash: Boolean(params.password_hash),
            user_metadata: params.user_metadata,
            app_metadata: params.app_metadata,
          });
          if (failing('createUser')) return { data: { user: null }, error: failResult() };
          if (byEmail(params.email)) {
            return { data: { user: null }, error: { status: 422, code: 'email_exists', message: 'A user with this email address has already been registered' } };
          }
          if (params.id && users.has(params.id)) {
            return { data: { user: null }, error: { status: 422, code: 'user_already_exists', message: 'User already registered' } };
          }
          const id = params.id || crypto.randomUUID();
          const hash = params.password_hash || bcrypt.hashSync(params.password, 4);
          users.set(id, { id, email: String(params.email).toLowerCase(), hash, user_metadata: params.user_metadata || {} });
          return { data: { user: { id, email: params.email } }, error: null };
        },
        async getUserById(id) {
          if (failing('getUserById')) return { data: { user: null }, error: failResult() };
          const u = users.get(id);
          return u
            ? { data: { user: { id: u.id, email: u.email } }, error: null }
            : { data: { user: null }, error: { status: 404, code: 'user_not_found', message: 'User not found' } };
        },
        async updateUserById(id, attrs) {
          calls.updateUserById.push(id);
          if (failing('updateUserById')) return { data: { user: null }, error: failResult() };
          const u = users.get(id);
          if (!u) return { data: { user: null }, error: { status: 404, code: 'user_not_found', message: 'User not found' } };
          if (attrs.password) u.hash = bcrypt.hashSync(attrs.password, 4);
          return { data: { user: { id } }, error: null };
        },
        async deleteUser(id) {
          calls.deleteUser.push(id);
          users.delete(id);
          return { data: {}, error: null };
        },
      },
    },
  };

  const anonFactory = () => ({
    auth: {
      async signInWithPassword({ email, password }) {
        calls.signIn.push(email);
        if (failing('signIn')) return { data: { user: null, session: null }, error: failResult() };
        const u = byEmail(email);
        if (!u || !bcrypt.compareSync(password, u.hash)) {
          return { data: { user: null, session: null }, error: { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' } };
        }
        return { data: { user: { id: u.id, email: u.email, user_metadata: u.user_metadata }, session: { access_token: 'mock' } }, error: null };
      },
      async signOut() {
        calls.signOut += 1;
        return { error: null };
      },
    },
  });

  return {
    users,
    calls,
    admin,
    anonFactory,
    fail(op, kind = 'outage') { failure = { op, kind }; },
    recover() { failure = null; },
    canSignIn(email, password) {
      const u = byEmail(email);
      return Boolean(u && bcrypt.compareSync(password, u.hash));
    },
  };
}

module.exports = { createMockSupabaseAuth };
