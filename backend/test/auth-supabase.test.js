const { test, describe, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const db = require('../src/config/db');
const { setSupabaseAdminForTests, setSupabaseAnonFactoryForTests } = require('../src/config/supabase');
const { createMockSupabaseAuth } = require('./helpers/mock-supabase-auth');

/**
 * AUTH_PROVIDER=supabase against the test database, with Supabase Auth mocked in memory.
 * Uses its own freshly registered users (other test files change the demo password).
 */
describe('Supabase Auth mode (Phase 3)', () => {
  const originalProvider = process.env.AUTH_PROVIDER;
  const mock = createMockSupabaseAuth();
  const stamp = Date.now();
  const email = (label) => `auth-${label}-${stamp}@pawpal.test`;
  const PASSWORD = 'Password123!';
  const USER_KEYS = ['area', 'email', 'id', 'name', 'phone', 'role'];

  const useProvider = (p) => { process.env.AUTH_PROVIDER = p; };
  const pawpalHash = async (id) => (await db.query('SELECT password_hash FROM users WHERE id = $1', [id])).rows[0].password_hash;
  const pawpalUserCount = async (mail) => Number((await db.query('SELECT count(*) FROM users WHERE lower(email) = lower($1)', [mail])).rows[0].count);

  before(() => {
    setSupabaseAdminForTests(mock.admin);
    setSupabaseAnonFactoryForTests(mock.anonFactory);
  });
  beforeEach(() => {
    useProvider('supabase');
    mock.recover();
  });
  afterEach(() => mock.recover()); // simulated outages never leak into the next group's setup
  after(() => {
    setSupabaseAdminForTests(null);
    setSupabaseAnonFactoryForTests(null);
    if (originalProvider === undefined) delete process.env.AUTH_PROVIDER;
    else process.env.AUTH_PROVIDER = originalProvider;
  });

  describe('registration', () => {
    test('creates PawPal user + Supabase Auth user with the same id; response unchanged', async () => {
      const agent = request.agent(app);
      const res = await agent.post('/api/auth/register').send({ name: 'Reg User', email: email('reg'), password: PASSWORD, phone: '017', area: 'Banani' });
      assert.equal(res.status, 201);
      assert.equal(res.body.message, 'Registration successful');
      assert.deepEqual(Object.keys(res.body.user).sort(), USER_KEYS);
      assert.equal(res.body.user.role, 'USER');

      const id = res.body.user.id;
      assert.ok(mock.users.has(id), 'Supabase Auth user has the PawPal id');
      const call = mock.calls.createUser.find((c) => c.id === id);
      assert.equal(call.email_confirm, true);
      assert.equal(call.user_metadata, undefined, 'no metadata (roles are never stored in Supabase)');
      assert.equal(call.app_metadata, undefined);
      assert.ok(await bcrypt.compare(PASSWORD, await pawpalHash(id)), 'PawPal bcrypt hash kept in sync (rollback safety)');

      const me = await agent.get('/api/auth/me');
      assert.equal(me.body.user.id, id);
    });

    test('duplicate email in PawPal -> 409, Supabase not called', async () => {
      const before = mock.calls.createUser.length;
      const res = await request(app).post('/api/auth/register').send({ name: 'Dup', email: email('reg'), password: PASSWORD });
      assert.equal(res.status, 409);
      assert.equal(res.body.error, 'An account with this email address already exists.');
      assert.equal(mock.calls.createUser.length, before);
    });

    test('email that exists only in Supabase Auth -> 409 and no PawPal row is left behind', async () => {
      const orphan = email('orphan');
      await mock.admin.auth.admin.createUser({ email: orphan, password: 'x123456' });
      const res = await request(app).post('/api/auth/register').send({ name: 'Orphan', email: orphan, password: PASSWORD });
      assert.equal(res.status, 409);
      assert.equal(await pawpalUserCount(orphan), 0);
    });

    test('Supabase outage during registration -> 503, nothing created anywhere', async () => {
      mock.fail('createUser');
      const mail = email('outage-reg');
      const agent = request.agent(app);
      const res = await agent.post('/api/auth/register').send({ name: 'Outage', email: mail, password: PASSWORD });
      assert.equal(res.status, 503);
      assert.match(res.body.error, /temporarily unavailable/);
      assert.equal(await pawpalUserCount(mail), 0, 'PawPal insert rolled back');
      assert.equal((await agent.get('/api/auth/me')).body.user, null, 'no session');
    });
  });

  describe('login, sessions and logout', () => {
    const mail = email('login');
    let userId;

    before(async () => {
      useProvider('supabase');
      const res = await request(app).post('/api/auth/register').send({ name: 'Login User', email: mail, password: PASSWORD });
      userId = res.body.user.id;
    });

    test('correct password -> 200, same response, session works, Supabase session revoked', async () => {
      const agent = request.agent(app);
      const signOutsBefore = mock.calls.signOut;
      const res = await agent.post('/api/auth/login').send({ email: mail.toUpperCase(), password: PASSWORD });
      assert.equal(res.status, 200);
      assert.equal(res.body.message, 'Login successful');
      assert.deepEqual(Object.keys(res.body.user).sort(), USER_KEYS);
      assert.equal(res.body.user.id, userId);
      assert.equal(mock.calls.signOut, signOutsBefore + 1, 'Supabase session revoked right away');
      assert.equal((await agent.get('/api/auth/me')).body.user.id, userId);
      assert.equal((await agent.get('/api/pets')).status, 200, 'protected route accessible');

      const out = await agent.post('/api/auth/logout');
      assert.equal(out.status, 200);
      assert.equal((await agent.get('/api/auth/me')).body.user, null);
      assert.equal((await agent.get('/api/pets')).status, 401);
    });

    test('wrong password and unknown email -> identical 401', async () => {
      const wrong = await request(app).post('/api/auth/login').send({ email: mail, password: 'nope-nope' });
      const unknown = await request(app).post('/api/auth/login').send({ email: email('nobody'), password: PASSWORD });
      for (const res of [wrong, unknown]) {
        assert.equal(res.status, 401);
        assert.equal(res.body.error, 'Invalid email or password.');
      }
    });

    test('Supabase outage -> 503, fails closed (no fallback to local hashes), no session', async () => {
      mock.fail('signIn');
      const agent = request.agent(app);
      const res = await agent.post('/api/auth/login').send({ email: mail, password: PASSWORD });
      assert.equal(res.status, 503);
      assert.equal((await agent.get('/api/auth/me')).body.user, null);
    });

    test('Supabase rate limit -> 429', async () => {
      mock.fail('signIn', 'rateLimit');
      const res = await request(app).post('/api/auth/login').send({ email: mail, password: PASSWORD });
      assert.equal(res.status, 429);
    });

    test('Supabase account with the same email but a different id is denied', async () => {
      const mismatch = email('mismatch');
      useProvider('local');
      await request(app).post('/api/auth/register').send({ name: 'Mismatch', email: mismatch, password: PASSWORD });
      useProvider('supabase');
      await mock.admin.auth.admin.createUser({ email: mismatch, password: PASSWORD }); // random different id
      const res = await request(app).post('/api/auth/login').send({ email: mismatch, password: PASSWORD });
      assert.equal(res.status, 401);
    });

    test('roles come from PawPal, never from Supabase metadata', async () => {
      mock.users.get(userId).user_metadata = { role: 'ADMIN' };
      const res = await request(app).post('/api/auth/login').send({ email: mail, password: PASSWORD });
      assert.equal(res.body.user.role, 'USER');
    });
  });

  describe('existing users not yet in Supabase Auth (migration on first login)', () => {
    test('correct password -> imported with the SAME id and SAME bcrypt hash, then logged in', async () => {
      const mail = email('legacy');
      useProvider('local');
      const reg = await request(app).post('/api/auth/register').send({ name: 'Legacy', email: mail, password: PASSWORD });
      const id = reg.body.user.id;
      assert.equal(mock.users.has(id), false, 'local registration does not touch Supabase');

      useProvider('supabase');
      const res = await request(app).post('/api/auth/login').send({ email: mail, password: PASSWORD });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.id, id);
      assert.equal(mock.users.get(id).hash, await pawpalHash(id), 'imported with the existing bcrypt hash');
      const call = mock.calls.createUser.find((c) => c.id === id);
      assert.equal(call.hasPasswordHash, true);
      assert.equal(call.hasPassword, false, 'plain password never sent for imports');

      const again = await request(app).post('/api/auth/login').send({ email: mail, password: PASSWORD });
      assert.equal(again.status, 200, 'second login goes straight through Supabase');
    });

    test('wrong password -> 401 and the user is NOT imported', async () => {
      const mail = email('legacy-wrong');
      useProvider('local');
      const reg = await request(app).post('/api/auth/register').send({ name: 'Legacy2', email: mail, password: PASSWORD });
      useProvider('supabase');
      const res = await request(app).post('/api/auth/login').send({ email: mail, password: 'wrong-password' });
      assert.equal(res.status, 401);
      assert.equal(mock.users.has(reg.body.user.id), false);
    });
  });

  describe('password change', () => {
    const mail = email('pw');
    const agent = request.agent(app);
    let id;

    before(async () => {
      useProvider('supabase');
      id = (await agent.post('/api/auth/register').send({ name: 'Pw User', email: mail, password: PASSWORD })).body.user.id;
    });

    test('wrong current password -> 400 with the original message, nothing changed', async () => {
      const hashBefore = await pawpalHash(id);
      const res = await agent.patch('/api/users/me/password').send({ currentPassword: 'wrong-one', newPassword: 'NewPass456!' });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Current password is incorrect.');
      assert.equal(await pawpalHash(id), hashBefore);
      assert.ok(mock.canSignIn(mail, PASSWORD));
    });

    test('Supabase outage during update -> 503, both systems keep the old password', async () => {
      const hashBefore = await pawpalHash(id);
      mock.fail('updateUserById');
      const res = await agent.patch('/api/users/me/password').send({ currentPassword: PASSWORD, newPassword: 'NewPass456!' });
      assert.equal(res.status, 503);
      assert.equal(await pawpalHash(id), hashBefore, 'PawPal hash rolled back');
      assert.ok(mock.canSignIn(mail, PASSWORD));
    });

    test('success -> Supabase and PawPal both updated; works in both auth modes', async () => {
      const res = await agent.patch('/api/users/me/password').send({ currentPassword: PASSWORD, newPassword: 'NewPass456!' });
      assert.equal(res.status, 200);
      assert.equal(res.body.message, 'Password updated successfully.');
      assert.ok(mock.canSignIn(mail, 'NewPass456!'));
      assert.equal(mock.canSignIn(mail, PASSWORD), false);

      assert.equal((await request(app).post('/api/auth/login').send({ email: mail, password: 'NewPass456!' })).status, 200);
      assert.equal((await request(app).post('/api/auth/login').send({ email: mail, password: PASSWORD })).status, 401);

      useProvider('local'); // rollback scenario: local mode must accept the NEW password too
      assert.equal((await request(app).post('/api/auth/login').send({ email: mail, password: 'NewPass456!' })).status, 200);
    });
  });

  describe('role-based authorization in Supabase mode', () => {
    test('ADMIN can change any report status; another USER gets 403', async () => {
      const reporter = request.agent(app);
      const otherUser = request.agent(app);
      const admin = request.agent(app);
      await reporter.post('/api/auth/register').send({ name: 'Reporter', email: email('reporter'), password: PASSWORD });
      await otherUser.post('/api/auth/register').send({ name: 'Other', email: email('other'), password: PASSWORD });

      const adminLogin = await admin.post('/api/auth/login').send({ email: 'admin@pawpal.com', password: 'Admin123!' });
      assert.equal(adminLogin.status, 200, 'seeded admin migrated on first Supabase login');
      assert.equal(adminLogin.body.user.role, 'ADMIN');

      const report = await reporter.post('/api/reports').send({
        report_type: 'Stray', animal_type: 'Dog', location: 'Uttara, Dhaka', animal_condition: 'Limping',
        description: 'Role check report', contact_information: '01700000002',
      });
      assert.equal(report.status, 201);
      const statusUrl = `/api/reports/${report.body.report.id}/status`;

      assert.equal((await otherUser.patch(statusUrl).send({ status: 'In Progress' })).status, 403);
      assert.equal((await admin.patch(statusUrl).send({ status: 'In Progress' })).status, 200);
    });
  });

  describe('local mode is unchanged', () => {
    test('AUTH_PROVIDER=local never calls Supabase', async () => {
      useProvider('local');
      const signIns = mock.calls.signIn.length;
      const creates = mock.calls.createUser.length;
      const agent = request.agent(app);
      const mail = email('local-only');
      assert.equal((await agent.post('/api/auth/register').send({ name: 'Local', email: mail, password: PASSWORD })).status, 201);
      assert.equal((await agent.post('/api/auth/login').send({ email: mail, password: PASSWORD })).status, 200);
      assert.equal((await agent.patch('/api/users/me/password').send({ currentPassword: PASSWORD, newPassword: 'Another789!' })).status, 200);
      assert.equal(mock.calls.signIn.length, signIns);
      assert.equal(mock.calls.createUser.length, creates);
    });

    test('session cookie keeps its security flags', async () => {
      useProvider('local');
      const res = await request(app).post('/api/auth/register').send({ name: 'Cookie', email: email('cookie'), password: PASSWORD });
      const cookie = res.headers['set-cookie'].find((c) => c.startsWith('pawpal.sid='));
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /SameSite=Lax/i);
    });

    test('unknown AUTH_PROVIDER fails instead of silently choosing a mode', async () => {
      useProvider('magic');
      const mail = email('magic');
      const res = await request(app).post('/api/auth/register').send({ name: 'Magic', email: mail, password: PASSWORD });
      assert.equal(res.status, 500);
      assert.equal(await pawpalUserCount(mail), 0);
    });
  });
});
