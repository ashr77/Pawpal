const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { setSupabaseAdminForTests } = require('../src/config/supabase');
const { createMockSupabase } = require('./helpers/mock-supabase');
const { PNG } = require('./helpers/images');

/**
 * Upload + image permission rules with STORAGE_DRIVER=supabase.
 * Storage is mocked (no real Supabase calls); the database is the test database.
 */
describe('Protected images via /api/images (Supabase Phase 2)', () => {
  const originalDriver = process.env.STORAGE_DRIVER;
  const mock = createMockSupabase();
  const owner = request.agent(app);
  const other = request.agent(app);
  const admin = request.agent(app);
  const anon = () => request(app);
  const stamp = Date.now();
  let ownerId;
  let petImageUrl;
  let reportImageUrl;
  let reportWithImageId;
  let unreferencedImageUrl;

  const register = async (agent, label) => {
    const res = await agent.post('/api/auth/register').send({
      name: `Image ${label}`,
      email: `img-${label}-${stamp}@pawpal.test`,
      password: 'Password123!',
    });
    assert.equal(res.status, 201);
    return res.body.user.id;
  };

  const upload = async (agent) => {
    const res = await agent.post('/api/upload').attach('image', PNG, 'photo.png');
    assert.equal(res.status, 201);
    return res;
  };

  const expectRedirect = (res, key) => {
    assert.equal(res.status, 302);
    assert.ok(res.headers.location.startsWith('https://mock.supabase.co/storage/v1/object/sign/pawpal-images/'));
    assert.ok(res.headers.location.includes(key));
    assert.match(res.headers['cache-control'], /^private/);
  };

  before(async () => {
    process.env.STORAGE_DRIVER = 'supabase';
    setSupabaseAdminForTests(mock);
    ownerId = await register(owner, 'owner');
    await register(other, 'other');
    const login = await admin.post('/api/auth/login').send({ email: 'admin@pawpal.com', password: 'Admin123!' });
    assert.equal(login.status, 200);
  });

  after(() => {
    setSupabaseAdminForTests(null);
    if (originalDriver === undefined) delete process.env.STORAGE_DRIVER;
    else process.env.STORAGE_DRIVER = originalDriver;
  });

  test('POST /api/upload keeps its response shape and stores under the uploader id', async () => {
    const res = await upload(owner);
    assert.deepEqual(Object.keys(res.body).sort(), ['filename', 'imageUrl', 'message']);
    assert.equal(res.body.message, 'Image uploaded successfully');
    assert.match(res.body.imageUrl, new RegExp(`^/api/images/${ownerId}/img-\\d+-[0-9a-f]{12}\\.png$`));
    assert.ok(res.body.imageUrl.endsWith(res.body.filename));
    assert.ok(mock.objects.has(`${ownerId}/${res.body.filename}`));
    unreferencedImageUrl = res.body.imageUrl;
  });

  test('POST /api/upload still requires login', async () => {
    const res = await anon().post('/api/upload').attach('image', Buffer.from('x'), 'x.png');
    assert.equal(res.status, 401);
  });

  test('a freshly uploaded (not yet used) image is visible only to its uploader and admins', async () => {
    const key = unreferencedImageUrl.replace('/api/images/', '');
    expectRedirect(await owner.get(unreferencedImageUrl), key);
    expectRedirect(await admin.get(unreferencedImageUrl), key);
    assert.equal((await other.get(unreferencedImageUrl)).status, 403);
    assert.equal((await anon().get(unreferencedImageUrl)).status, 401);
  });

  test('pet images: owner and admin only', async () => {
    petImageUrl = (await upload(owner)).body.imageUrl;
    const pet = await owner.post('/api/pets').send({ name: 'Mochi', animal_type: 'Cat', image_url: petImageUrl });
    assert.equal(pet.status, 201);
    assert.equal(pet.body.pet.image_url, petImageUrl);

    const key = petImageUrl.replace('/api/images/', '');
    expectRedirect(await owner.get(petImageUrl), key);
    expectRedirect(await admin.get(petImageUrl), key);
    assert.equal((await other.get(petImageUrl)).status, 403);
    assert.equal((await anon().get(petImageUrl)).status, 401);
  });

  test('rescue report images are public, like the reports themselves', async () => {
    reportImageUrl = (await upload(owner)).body.imageUrl;
    const report = await owner.post('/api/reports').send({
      report_type: 'Injured',
      animal_type: 'Dog',
      location: 'Dhanmondi, Dhaka',
      animal_condition: 'Bleeding paw',
      description: 'Injured dog near the lake',
      contact_information: '01700000000',
      image_url: reportImageUrl,
    });
    assert.equal(report.status, 201);
    assert.equal(report.body.report.image_url, reportImageUrl);

    const key = reportImageUrl.replace('/api/images/', '');
    expectRedirect(await anon().get(reportImageUrl), key);
    expectRedirect(await other.get(reportImageUrl), key);
    expectRedirect(await owner.get(reportImageUrl), key);
    reportWithImageId = report.body.report.id;
  });

  test('FR-18: a moderator-hidden report image is no longer public; restore makes it public again', async () => {
    const key = reportImageUrl.replace('/api/images/', '');
    assert.equal((await admin.patch(`/api/admin/reports/${reportWithImageId}/hide`)).status, 200);
    assert.equal((await anon().get(reportImageUrl)).status, 401);
    assert.equal((await other.get(reportImageUrl)).status, 403);
    expectRedirect(await owner.get(reportImageUrl), key); // uploader keeps access
    expectRedirect(await admin.get(reportImageUrl), key);
    assert.equal((await admin.patch(`/api/admin/reports/${reportWithImageId}/restore`)).status, 200);
    expectRedirect(await anon().get(reportImageUrl), key);
  });

  test("another user cannot make someone else's pet image public by putting it in their own report", async () => {
    const report = await other.post('/api/reports').send({
      report_type: 'Found',
      animal_type: 'Cat',
      location: 'Gulshan, Dhaka',
      animal_condition: 'Unknown',
      description: 'Trying to expose a private image',
      contact_information: '01700000001',
      image_url: petImageUrl,
    });
    assert.equal(report.status, 201);
    assert.equal((await anon().get(petImageUrl)).status, 401);
    assert.equal((await other.get(petImageUrl)).status, 403);
  });

  test('legacy images (unreferenced old uploads) are admin-only', async () => {
    const legacyUrl = '/api/images/legacy/img-1796671415703-f9d97fa5c137.png';
    mock.objects.set('legacy/img-1796671415703-f9d97fa5c137.png', Buffer.from('legacy'));
    expectRedirect(await admin.get(legacyUrl), 'legacy/img-1796671415703-f9d97fa5c137.png');
    assert.equal((await owner.get(legacyUrl)).status, 403);
    assert.equal((await anon().get(legacyUrl)).status, 401);
  });

  test('malformed keys and missing objects return 404 without calling storage', async () => {
    const before = mock.calls.signed.length;
    for (const bad of ['/api/images/..%2F..%2F.env/x', `/api/images/${ownerId}/notes.txt`, '/api/images/someone/img-1796671415703-f9d97fa5c137.png']) {
      assert.equal((await admin.get(bad)).status, 404, bad);
    }
    assert.equal(mock.calls.signed.length, before, 'invalid keys must not reach storage');
    assert.equal((await admin.get(`/api/images/${ownerId}/img-1796671415703-000000000000.png`)).status, 404);
  });

  test('signed URLs are short-lived (5 minutes)', () => {
    assert.ok(mock.calls.signed.length > 0);
    assert.ok(mock.calls.signed.every((c) => c.expiresIn === 300));
  });
});
