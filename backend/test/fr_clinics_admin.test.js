/**
 * FR-19 (manage clinics), FR-12 (browse/search clinics), FR-13 (clinic information pages).
 */
const { describe, test, before } = require('node:test');
const assert = require('node:assert/strict');
const { newUser, adminAgent, anon } = require('./helpers/accounts');

describe('FR-19 / FR-12 / FR-13: veterinary clinic directory and administration', () => {
  const tag = `Clinic${Date.now()}`;
  const valid = {
    name: `${tag} Animal Care`,
    address: 'House 5, Road 2, Mohammadpur, Dhaka',
    area: `Mohammadpur${tag}`,
    phone: '01710000000',
    services: 'Vaccinations, Deworming, General Consultation',
    emergency_available: false,
  };
  let user;
  let admin;
  let clinicId;

  before(async () => {
    user = await newUser('clinicUser');
    admin = await adminAgent();
  });

  test('FR-19.AC-03: anonymous and ordinary users cannot add, edit or delete clinics', async () => {
    // The public clinic routes accept no writes at all.
    assert.equal((await anon().post('/api/clinics').send(valid)).status, 404);
    assert.equal((await anon().post('/api/admin/clinics').send(valid)).status, 401);
    assert.equal((await user.agent.post('/api/admin/clinics').send(valid)).status, 403);
    const any = (await anon().get('/api/clinics')).body.clinics[0];
    assert.equal((await user.agent.patch(`/api/admin/clinics/${any.id}`).send({ name: 'Hacked' })).status, 403);
    assert.equal((await user.agent.delete(`/api/admin/clinics/${any.id}`)).status, 403);
    assert.equal((await anon().delete(`/api/admin/clinics/${any.id}`)).status, 401);
    const after = (await anon().get(`/api/clinics/${any.id}`)).body.clinic;
    assert.equal(after.name, any.name, 'clinic unchanged');
  });

  test('FR-19: invalid clinic data is rejected with readable messages', async () => {
    const res = await admin.post('/api/admin/clinics').send({ ...valid, name: '   ', phone: '' });
    assert.equal(res.status, 400);
    const fields = res.body.details.map((d) => d.field);
    assert.ok(fields.includes('name') && fields.includes('phone'));
    assert.match(res.body.details.find((d) => d.field === 'name').message, /Clinic name is required/);
  });

  test('FR-19.AC-01 / FR-12.AC-01..02: an admin-created clinic appears publicly (no login) and is searchable', async () => {
    const res = await admin.post('/api/admin/clinics').send(valid);
    assert.equal(res.status, 201);
    clinicId = res.body.clinic.id;
    assert.equal(res.body.clinic.opening_hours, null, 'optional hours stored as NULL, not invented');

    const byName = await anon().get(`/api/clinics?search=${encodeURIComponent(tag)}`);
    assert.equal(byName.status, 200);
    assert.deepEqual(byName.body.clinics.map((c) => c.id), [clinicId]);

    const byArea = await anon().get(`/api/clinics?area=${encodeURIComponent(valid.area)}`);
    assert.deepEqual(byArea.body.clinics.map((c) => c.id), [clinicId]);
  });

  test('FR-13.AC-01..02: details page data; missing optional fields are null (UI shows "Not available")', async () => {
    const res = await anon().get(`/api/clinics/${clinicId}`);
    assert.equal(res.status, 200);
    const c = res.body.clinic;
    assert.equal(c.name, valid.name);
    assert.equal(c.address, valid.address);
    assert.equal(c.phone, valid.phone);
    assert.equal(c.services, valid.services);
    assert.equal(c.opening_hours, null);
    assert.equal(c.approximate_cost, null);
  });

  test('FR-19.AC-01: edits persist and are shown publicly', async () => {
    const res = await admin.patch(`/api/admin/clinics/${clinicId}`).send({ opening_hours: '9:00 AM - 8:00 PM', phone: '01710000099', emergency_available: true });
    assert.equal(res.status, 200);
    const pub = (await anon().get(`/api/clinics/${clinicId}`)).body.clinic;
    assert.equal(pub.opening_hours, '9:00 AM - 8:00 PM');
    assert.equal(pub.phone, '01710000099');
    assert.equal(pub.emergency_available, true);
    assert.equal(pub.name, valid.name, 'unsent fields unchanged');

    // Clearing an optional field stores NULL again.
    await admin.patch(`/api/admin/clinics/${clinicId}`).send({ opening_hours: '' });
    assert.equal((await anon().get(`/api/clinics/${clinicId}`)).body.clinic.opening_hours, null);

    // Required fields cannot be blanked on edit.
    assert.equal((await admin.patch(`/api/admin/clinics/${clinicId}`).send({ services: ' ' })).status, 400);
    assert.equal((await admin.patch(`/api/admin/clinics/${clinicId}`).send({})).status, 400);
  });

  test('FR-19.AC-02 / FR-12.AC-03: deleted clinics disappear; no-match search returns an empty list', async () => {
    const del = await admin.delete(`/api/admin/clinics/${clinicId}`);
    assert.equal(del.status, 200);
    assert.equal((await anon().get(`/api/clinics/${clinicId}`)).status, 404);
    const search = await anon().get(`/api/clinics?search=${encodeURIComponent(tag)}`);
    assert.equal(search.status, 200);
    assert.deepEqual(search.body.clinics, []);
    assert.equal((await admin.delete(`/api/admin/clinics/${clinicId}`)).status, 404);
    assert.equal((await admin.patch(`/api/admin/clinics/${clinicId}`).send({ name: 'Ghost clinic' })).status, 404);
  });
});
