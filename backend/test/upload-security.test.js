const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const { UPLOAD_DIR, detectImageType } = require('../src/services/storage.service');
const { PNG, GIF, WEBP, JPEG } = require('./helpers/images');

/**
 * Phase 4: stored-XSS fix for uploads. Content is validated by its real bytes, the
 * extension comes from the detected format, and /uploads never serves documents.
 * Runs with the default STORAGE_DRIVER=local.
 */
describe('Upload content validation and safe serving (Phase 4)', () => {
  const agent = request.agent(app);
  const created = [];
  const listUploads = () => new Set(fs.readdirSync(UPLOAD_DIR));
  const upload = (buffer, name, contentType) => agent.post('/api/upload').attach('image', buffer, { filename: name, contentType });
  const cleanup = (file) => { try { fs.unlinkSync(path.join(UPLOAD_DIR, file)); } catch { /* already gone */ } };

  before(async () => {
    const res = await agent.post('/api/auth/register').send({
      name: 'Upload Security', email: `upload-sec-${Date.now()}@pawpal.test`, password: 'Password123!',
    });
    assert.equal(res.status, 201);
  });

  test('detects the real format of PNG, JPEG, GIF and WEBP', () => {
    assert.deepEqual(detectImageType(PNG), { mime: 'image/png', ext: '.png' });
    assert.deepEqual(detectImageType(JPEG), { mime: 'image/jpeg', ext: '.jpg' });
    assert.deepEqual(detectImageType(GIF), { mime: 'image/gif', ext: '.gif' });
    assert.deepEqual(detectImageType(WEBP), { mime: 'image/webp', ext: '.webp' });
    assert.equal(detectImageType(Buffer.from('<html><script>alert(1)</script></html>')), null);
    assert.equal(detectImageType(Buffer.from('GIF8')), null);
  });

  test('legitimate uploads still work for all four formats (same response shape)', async () => {
    for (const [buf, name, type, ext] of [[PNG, 'a.png', 'image/png', '.png'], [JPEG, 'b.jpeg', 'image/jpeg', '.jpg'], [GIF, 'c.gif', 'image/gif', '.gif'], [WEBP, 'd.webp', 'image/webp', '.webp']]) {
      const res = await upload(buf, name, type);
      assert.equal(res.status, 201, name);
      assert.deepEqual(Object.keys(res.body).sort(), ['filename', 'imageUrl', 'message']);
      assert.match(res.body.filename, new RegExp(`^img-\\d+-[0-9a-f]{12}\\${ext}$`));
      assert.equal(res.body.imageUrl, `/uploads/${res.body.filename}`);
      created.push(res.body.filename);
    }
  });

  test('HTML disguised as an image (image/png + .png name) is rejected and nothing is stored', async () => {
    const before = listUploads();
    const res = await upload(Buffer.from('<html><script>alert(document.cookie)</script></html>'), 'cat.png', 'image/png');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Only JPEG, PNG, WEBP, and GIF images are allowed.');
    assert.deepEqual(listUploads(), before);
  });

  test('a real image sent with a dangerous name gets a safe extension from its content', async () => {
    const res = await upload(Buffer.concat([PNG, Buffer.from('<script>alert(1)</script>')]), 'evil.html', 'image/png');
    assert.equal(res.status, 201);
    assert.match(res.body.filename, /\.png$/);
    created.push(res.body.filename);
  });

  test('declared type is not trusted: a PNG declared as JPEG is stored as .png', async () => {
    const res = await upload(PNG, 'photo.jpg', 'image/jpeg');
    assert.equal(res.status, 201);
    assert.match(res.body.filename, /\.png$/);
    created.push(res.body.filename);
  });

  test('uploaded images are served as images with nosniff and a sandboxing CSP', async () => {
    const file = created[0];
    const res = await request(app).get(`/uploads/${file}`);
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /^image\/png/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.match(res.headers['content-security-policy'], /default-src 'none'; sandbox/);
  });

  test('/uploads never serves non-image files, even ones already on disk', async () => {
    const stray = `test-stray-${Date.now()}.html`;
    fs.writeFileSync(path.join(UPLOAD_DIR, stray), '<script>alert(1)</script>');
    try {
      const res = await request(app).get(`/uploads/${stray}`);
      assert.equal(res.status, 404);
      assert.doesNotMatch(res.text, /<script>/);
    } finally {
      cleanup(stray);
    }
  });

  test('cleanup of files created by this suite', () => {
    created.forEach(cleanup);
    for (const f of created) assert.equal(fs.existsSync(path.join(UPLOAD_DIR, f)), false);
  });
});

describe('Session fixation protection (Phase 4)', () => {
  const sid = (res) => (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('pawpal.sid='));

  test('login issues a new session id and the previous one stops working', async () => {
    const mail = `fixation-${Date.now()}@pawpal.test`;
    const first = await request(app).post('/api/auth/register').send({ name: 'Fixation', email: mail, password: 'Password123!' });
    const oldCookie = sid(first);
    assert.ok(oldCookie);

    // Log in again while presenting the old cookie (e.g. one planted by an attacker)
    const login = await request(app).post('/api/auth/login').set('Cookie', oldCookie).send({ email: mail, password: 'Password123!' });
    assert.equal(login.status, 200);
    const newCookie = sid(login);
    assert.ok(newCookie, 'a session cookie is issued on login');
    assert.notEqual(newCookie, oldCookie, 'session id changes on login');

    assert.equal((await request(app).get('/api/auth/me').set('Cookie', newCookie)).body.user.email, mail);
    assert.equal((await request(app).get('/api/auth/me').set('Cookie', oldCookie)).body.user, null, 'old session id no longer authenticated');
  });
});
