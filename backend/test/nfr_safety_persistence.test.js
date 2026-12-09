/**
 * NFR-10 (safe error handling) and NFR-07 (persistence across an application-server restart).
 * Runs in the isolated test environment like every other suite.
 */
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/db');
const { PASSWORD, uniqueEmail } = require('./helpers/accounts');

describe('NFR-10: safe error handling', () => {
  const originalQuery = db.query;
  const originalEnv = process.env.NODE_ENV;
  after(() => {
    db.query = originalQuery;
    process.env.NODE_ENV = originalEnv;
  });

  test('a controlled server error in production mode returns a generic message (no SQL, stack or secrets)', async () => {
    db.query = async () => {
      const err = new Error('relation "secret_internal_table" does not exist (password=hunter2)');
      err.code = '42P01';
      throw err;
    };
    process.env.NODE_ENV = 'production';
    const res = await request(app).get('/api/reports');
    db.query = originalQuery;
    process.env.NODE_ENV = originalEnv;
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: 'Internal server error' });
    const raw = JSON.stringify(res.body) + JSON.stringify(res.headers);
    for (const leak of ['secret_internal_table', 'hunter2', 'at ', '42P01', 'node_modules']) {
      assert.ok(!raw.includes(leak), `response must not contain "${leak}"`);
    }
  });

  test('expected failures give understandable messages without internals', async () => {
    const bad = await request(app).post('/api/auth/register').send({ email: 'not-an-email', password: '1' });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.details.every((d) => typeof d.message === 'string' && d.message.length > 3));
    const missing = await request(app).get('/api/reports/not-a-uuid');
    assert.equal(missing.status, 404);
    assert.ok(!JSON.stringify(missing.body).includes('invalid input syntax'));
    const unknown = await request(app).get('/api/does-not-exist');
    assert.deepEqual(unknown.body, { error: 'Endpoint not found' });
  });
});

describe('NFR-07: data persists after an application-server restart', () => {
  const PORT = 5199;
  const base = `http://127.0.0.1:${PORT}`;
  let server;

  function startServer() {
    // Same isolated environment: the child inherits the test env (DB, drivers, guard).
    const child = spawn(process.execPath, ['--require', './test/setup/test-env.js', 'src/server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, TEST_SERVER_PORT: String(PORT) },
      stdio: 'ignore',
    });
    return child;
  }
  async function waitUp() {
    for (let i = 0; i < 100; i++) {
      try {
        const r = await fetch(`${base}/api/health`);
        if (r.ok) return;
      } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('server did not start');
  }
  const stop = (child) => new Promise((resolve) => { child.once('exit', resolve); child.kill(); });

  after(async () => { if (server && server.exitCode === null) await stop(server); });

  test('report, pet, health record and account written before a restart are read back after it', async () => {
    server = startServer();
    await waitUp();
    const email = uniqueEmail('restart');
    const reg = await fetch(`${base}/api/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Restart Tester', email, password: PASSWORD }),
    });
    assert.equal(reg.status, 201);
    const cookie = reg.headers.get('set-cookie').split(';')[0];
    const post = (p, body) => fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
    const report = await post('/api/reports', { report_type: 'Stray', animal_type: 'Dog', location: 'Restart lane', animal_condition: 'Fine', description: 'Persistence check report', contact_information: '01700000000' });
    assert.equal(report.status, 201);
    const pet = await post('/api/pets', { name: 'Persisto', animal_type: 'Cat' });
    assert.equal(pet.status, 201);
    const rec = await post(`/api/pets/${pet.body.pet.id}/health-records`, { record_category: 'Vaccination', item_name: 'Restart vaccine', administered_date: '2026-12-01', next_due_date: '2027-12-01' });
    assert.equal(rec.status, 201);

    await stop(server); // application server restart
    server = startServer();
    await waitUp();

    // Same session cookie still works (sessions are stored in PostgreSQL) and data is intact.
    const get = (p) => fetch(`${base}${p}`, { headers: { Cookie: cookie } }).then((r) => r.json());
    assert.equal((await get(`/api/reports/${report.body.report.id}`)).report.description, 'Persistence check report');
    const recs = (await get(`/api/pets/${pet.body.pet.id}/health-records`)).records;
    assert.equal(recs[0].item_name, 'Restart vaccine');
    assert.equal(recs[0].next_due_date, '2027-12-01');
    const fresh = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
    assert.equal(fresh.status, 200, 'account still usable after restart');
    const articles = await fetch(`${base}/api/articles`).then((r) => r.json());
    assert.ok(articles.articles.length >= 6, 'published guides persist');
  });
});
