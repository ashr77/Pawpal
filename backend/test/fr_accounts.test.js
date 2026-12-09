/**
 * FR-01 (registration), FR-02 (login/logout/protected access), FR-03 (profile management).
 */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, uniqueEmail, newUser, anon, PASSWORD } = require('./helpers/accounts');
const db = require('../src/config/db');

describe('FR-01: account registration', () => {
  test('FR-01.AC-01: a valid unused email creates exactly one account (phone optional)', async () => {
    const email = uniqueEmail('reg');
    const res = await anon().post('/api/auth/register').send({ name: 'New Person', email, password: PASSWORD });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.password_hash, undefined, 'hash never returned');
    const n = (await db.query('SELECT COUNT(*)::int c FROM users WHERE email = $1', [email])).rows[0].c;
    assert.equal(n, 1);
    const stored = (await db.query('SELECT password_hash FROM users WHERE email = $1', [email])).rows[0].password_hash;
    assert.notEqual(stored, PASSWORD);
    assert.match(stored, /^\$2[aby]\$/, 'bcrypt hash stored, not plaintext');
  });

  test('FR-01.AC-02: duplicate email (any letter case) is rejected with a readable error', async () => {
    const { email } = await newUser('dup');
    const res = await anon().post('/api/auth/register').send({ name: 'Copy', email: email.toUpperCase(), password: PASSWORD });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /already exists/i);
    const n = (await db.query('SELECT COUNT(*)::int c FROM users WHERE LOWER(email) = LOWER($1)', [email])).rows[0].c;
    assert.equal(n, 1);
  });

  test('FR-01.AC-02: missing required fields are rejected with readable, field-level messages', async () => {
    for (const [field, body] of [
      ['name', { email: uniqueEmail('n'), password: PASSWORD }],
      ['email', { name: 'No Email', password: PASSWORD }],
      ['password', { name: 'No Pass', email: uniqueEmail('p') }],
    ]) {
      const res = await anon().post('/api/auth/register').send(body);
      assert.equal(res.status, 400, field);
      const d = res.body.details.find((x) => x.field === field);
      assert.ok(d && d.message.length > 3, `${field} has a readable message`);
    }
  });

  test('FR-01.AC-02: a name made only of spaces is rejected (register and profile)', async () => {
    const res = await anon().post('/api/auth/register').send({ name: '    ', email: uniqueEmail('blank'), password: PASSWORD });
    assert.equal(res.status, 400);
    assert.ok(res.body.details.some((d) => d.field === 'name'));
    const u = await newUser('blankProfile');
    assert.equal((await u.agent.patch('/api/users/me').send({ name: '   ' })).status, 400);
    assert.equal((await u.agent.get('/api/users/me')).body.profile.name, 'FR blankProfile');
  });

  test('FR-01.AC-03: the stored account can sign in later', async () => {
    const { email } = await newUser('later');
    const res = await anon().post('/api/auth/login').send({ email, password: PASSWORD });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, email);
  });
});

describe('FR-02: login, logout and protected access', () => {
  test('FR-02.AC-01: valid credentials create a session; invalid ones do not', async () => {
    const { email } = await newUser('login');
    const good = request.agent(app);
    assert.equal((await good.post('/api/auth/login').send({ email, password: PASSWORD })).status, 200);
    assert.equal((await good.get('/api/users/me')).status, 200);

    const bad = request.agent(app);
    const res = await bad.post('/api/auth/login').send({ email, password: 'WrongPassword1!' });
    assert.equal(res.status, 401);
    assert.equal((await bad.get('/api/users/me')).status, 401);
  });

  test('FR-02.AC-02: after logout the previous session cookie cannot access protected functions', async () => {
    const { email } = await newUser('logout');
    const login = await anon().post('/api/auth/login').send({ email, password: PASSWORD });
    const cookie = login.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
    assert.equal((await anon().get('/api/pets').set('Cookie', cookie)).status, 200);
    assert.equal((await anon().post('/api/auth/logout').set('Cookie', cookie)).status, 200);
    assert.equal((await anon().get('/api/pets').set('Cookie', cookie)).status, 401, 'old cookie rejected');
    assert.equal((await anon().post('/api/reports').set('Cookie', cookie).send({})).status, 401);
  });

  test('FR-02.AC-03: anonymous requests to protected functions are rejected', async () => {
    for (const [method, url] of [['get', '/api/users/me'], ['get', '/api/pets'], ['get', '/api/reminders'], ['post', '/api/reports'], ['post', '/api/upload'], ['get', '/api/users/me/offers']]) {
      assert.equal((await anon()[method](url)).status, 401, `${method} ${url}`);
    }
  });
});

describe('FR-03: account profile management', () => {
  test('FR-03.AC-01: profile edits persist after refresh and signing in again', async () => {
    const u = await newUser('profile');
    const res = await u.agent.patch('/api/users/me').send({ name: 'Updated Name', phone: '01811111111', area: 'Uttara, Dhaka' });
    assert.equal(res.status, 200);
    assert.equal((await u.agent.get('/api/users/me')).body.profile.area, 'Uttara, Dhaka', 'after refresh');
    await u.agent.post('/api/auth/logout');
    const again = request.agent(app);
    await again.post('/api/auth/login').send({ email: u.email, password: PASSWORD });
    const me = (await again.get('/api/users/me')).body.profile;
    assert.equal(me.name, 'Updated Name');
    assert.equal(me.phone, '01811111111');
    assert.equal(me.area, 'Uttara, Dhaka');
  });

  test("FR-03.AC-02: an ordinary user cannot edit another user's profile", async () => {
    const a = await newUser('profA');
    const b = await newUser('profB');
    // There is no id-based profile route; extra fields such as id or role are ignored.
    assert.equal((await a.agent.patch(`/api/users/${b.user.id}`).send({ name: 'Hijack' })).status, 404);
    await a.agent.patch('/api/users/me').send({ name: 'Still A', id: b.user.id, role: 'ADMIN' });
    const rowB = (await db.query('SELECT name, role FROM users WHERE id = $1', [b.user.id])).rows[0];
    assert.equal(rowB.name, 'FR profB');
    const rowA = (await db.query('SELECT name, role FROM users WHERE id = $1', [a.user.id])).rows[0];
    assert.equal(rowA.name, 'Still A');
    assert.equal(rowA.role, 'USER', 'cannot self-promote to admin');
  });
});
