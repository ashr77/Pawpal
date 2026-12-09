/**
 * FR-04 (submission), FR-06 (editing own reports), FR-08 (urgency + sorting),
 * FR-09 (case status), FR-10 (I Can Help offers), FR-11 (viewing offers).
 */
const { describe, test, before } = require('node:test');
const assert = require('node:assert/strict');
const { newUser, adminAgent, anon, reportPayload } = require('./helpers/accounts');
const { PNG } = require('./helpers/images');
const db = require('../src/config/db');

describe('FR-04: animal report submission', () => {
  let a;
  before(async () => { a = await newUser('submit'); });

  test('FR-04.AC-01: a valid report creates exactly one Active report with id, time and reporter', async () => {
    const marker = `sub${Date.now()}`;
    const before = (await db.query('SELECT COUNT(*)::int c FROM rescue_reports WHERE description LIKE $1', [`%${marker}%`])).rows[0].c;
    const res = await a.agent.post('/api/reports').send(reportPayload(marker, { report_type: 'Lost' }));
    assert.equal(res.status, 201);
    const r = res.body.report;
    assert.match(r.id, /^[0-9a-f-]{36}$/);
    assert.equal(r.status, 'Active');
    assert.equal(r.urgency, 'Normal');
    assert.equal(r.reporter_id, a.user.id);
    assert.ok(!Number.isNaN(Date.parse(r.created_at)));
    const after = (await db.query('SELECT COUNT(*)::int c FROM rescue_reports WHERE description LIKE $1', [`%${marker}%`])).rows[0].c;
    assert.equal(after - before, 1);
  });

  test('FR-04.AC-01: all five official report types are accepted; urgency defaults to Normal', async () => {
    for (const t of ['Injured', 'Abandoned', 'Stray', 'Lost', 'Found']) {
      const payload = reportPayload(`type${t}${Date.now()}`, { report_type: t });
      delete payload.urgency;
      const res = await a.agent.post('/api/reports').send(payload);
      assert.equal(res.status, 201, t);
      assert.equal(res.body.report.urgency, 'Normal');
    }
  });

  test('FR-04.AC-02: missing or blank required fields are rejected and nothing is saved', async () => {
    for (const field of ['animal_type', 'location', 'description', 'animal_condition']) {
      const marker = `miss${field}${Date.now()}`;
      const payload = reportPayload(marker);
      payload[field] = '   ';
      const res = await a.agent.post('/api/reports').send(payload);
      assert.equal(res.status, 400, field);
      assert.ok(res.body.details.some((d) => d.field === field));
      const n = (await db.query('SELECT COUNT(*)::int c FROM rescue_reports WHERE description LIKE $1 OR location LIKE $1', [`%${marker}%`])).rows[0].c;
      assert.equal(n, 0);
    }
    assert.equal((await a.agent.post('/api/reports').send(reportPayload('x', { report_type: 'Sick' }))).status, 400);
    const noCondition = reportPayload(`nocond${Date.now()}`);
    delete noCondition.animal_condition;
    const res = await a.agent.post('/api/reports').send(noCondition);
    assert.equal(res.status, 400, 'condition is required (FR-04)');
    assert.match(res.body.details[0].message, /condition/);
  });

  test('repeated or array query parameters are handled without server errors', async () => {
    for (const q of ['search=a&search=b', 'search[]=x', 'area=a&area=b', 'status=Active&status=Resolved']) {
      const r = await anon().get(`/api/reports?${q}`);
      assert.ok(r.status < 500, `/api/reports?${q} -> ${r.status}`);
    }
    for (const q of ['search=a&search=b', 'area[]=x']) {
      assert.ok((await anon().get(`/api/clinics?${q}`)).status < 500);
    }
  });

  test('FR-04.AC-02: unsupported photo formats are rejected; anonymous users cannot report', async () => {
    const bad = await a.agent.post('/api/upload').attach('image', Buffer.from('%PDF-1.4 fake'), { filename: 'x.pdf', contentType: 'application/pdf' });
    assert.equal(bad.status, 400);
    const disguised = await a.agent.post('/api/upload').attach('image', Buffer.from('<html>nope</html>'), { filename: 'x.png', contentType: 'image/png' });
    assert.equal(disguised.status, 400);
    assert.equal((await anon().post('/api/reports').send(reportPayload('anon'))).status, 401);
  });

  test('FR-04.AC-03: an uploaded photo appears on the saved report', async () => {
    const up = await a.agent.post('/api/upload').attach('image', PNG, 'cat.png');
    assert.equal(up.status, 201);
    const res = await a.agent.post('/api/reports').send(reportPayload(`photo${Date.now()}`, { image_url: up.body.imageUrl }));
    assert.equal(res.status, 201);
    const detail = await anon().get(`/api/reports/${res.body.report.id}`);
    assert.equal(detail.body.report.image_url, up.body.imageUrl);
    assert.equal((await anon().get(up.body.imageUrl)).status, 200, 'image is served');
  });
});

describe('FR-06 / FR-08 / FR-09: editing, urgency and status', () => {
  const marker = `edit${Date.now()}`;
  let owner;
  let other;
  let admin;
  let id;

  before(async () => {
    owner = await newUser('editOwner');
    other = await newUser('editOther');
    admin = await adminAgent();
    id = (await owner.agent.post('/api/reports').send(reportPayload(marker))).body.report.id;
  });

  test('FR-06.AC-01: the reporter can edit an Active report and changes persist', async () => {
    const res = await owner.agent.patch(`/api/reports/${id}`).send({ description: `Updated details ${marker}`, location: `Mirpur ${marker}`, report_type: 'Stray' });
    assert.equal(res.status, 200);
    const pub = (await anon().get(`/api/reports/${id}`)).body.report;
    assert.equal(pub.description, `Updated details ${marker}`);
    assert.equal(pub.location, `Mirpur ${marker}`);
    assert.equal(pub.report_type, 'Stray');
    assert.equal(pub.image_url, '', 'photo untouched when not sent');
  });

  test('FR-06.AC-02: another ordinary user cannot edit the report', async () => {
    const res = await other.agent.patch(`/api/reports/${id}`).send({ description: 'Hijacked description' });
    assert.equal(res.status, 403);
    assert.equal((await anon().patch(`/api/reports/${id}`).send({ description: 'Anonymous edit' })).status, 401);
    assert.equal((await anon().get(`/api/reports/${id}`)).body.report.description, `Updated details ${marker}`);
  });

  test('FR-06: invalid edits are rejected', async () => {
    assert.equal((await owner.agent.patch(`/api/reports/${id}`).send({ description: '  ' })).status, 400);
    assert.equal((await owner.agent.patch(`/api/reports/${id}`).send({ urgency: 'Extreme' })).status, 400);
  });

  test('FR-08.AC-03: changing urgency changes the saved label and the sort position', async () => {
    const order = async () => (await anon().get(`/api/reports?search=${marker}`)).body.reports;
    const second = (await owner.agent.post('/api/reports').send(reportPayload(marker, { urgency: 'Urgent' }))).body.report.id;
    let list = await order();
    assert.deepEqual(list.map((r) => r.id), [second, id], 'Urgent before Normal');

    assert.equal((await owner.agent.patch(`/api/reports/${id}`).send({ urgency: 'Critical' })).status, 200);
    list = await order();
    assert.deepEqual(list.map((r) => r.id), [id, second], 'now Critical first');
    assert.equal(list[0].urgency, 'Critical');
  });

  test('FR-09.AC-01..02: reporter/admin change status; others cannot; changes show in feed and details', async () => {
    assert.equal((await other.agent.patch(`/api/reports/${id}/status`).send({ status: 'Resolved' })).status, 403);
    assert.equal((await owner.agent.patch(`/api/reports/${id}/status`).send({ status: 'In Progress' })).status, 200);
    const feed = (await anon().get(`/api/reports?search=${marker}&status=In%20Progress`)).body.reports;
    assert.ok(feed.some((r) => r.id === id));
    assert.equal((await owner.agent.patch(`/api/reports/${id}`).send({ animal_condition: 'Being treated' })).status, 200, 'In Progress still editable');
    assert.equal((await admin.patch(`/api/reports/${id}/status`).send({ status: 'Resolved' })).status, 200);
    assert.equal((await anon().get(`/api/reports/${id}`)).body.report.status, 'Resolved');
  });

  test('FR-06.AC-03: a Resolved report cannot be edited by its ordinary reporter (admin may moderate)', async () => {
    const res = await owner.agent.patch(`/api/reports/${id}`).send({ description: 'Edit after resolution' });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Resolved/);
    assert.notEqual((await anon().get(`/api/reports/${id}`)).body.report.description, 'Edit after resolution');
    assert.equal((await admin.patch(`/api/reports/${id}`).send({ animal_condition: 'Recovered (admin note)' })).status, 200);
  });

  test('FR-09.AC-03 / FR-10.AC-02: Resolved cases do not accept new offers', async () => {
    const res = await other.agent.post(`/api/reports/${id}/offers`).send({ help_type: 'Rescue', message: 'Can I still help?' });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /resolved/i);
  });
});

describe('FR-08.AC-02: deterministic urgency sort on a mixed dataset', () => {
  test('Critical > Urgent > Normal, newest first within each level', async () => {
    const owner = await newUser('sorter');
    const marker = `sort${Date.now()}`;
    // Fixed timestamps so the expected order does not depend on insertion timing.
    const rows = [
      ['N-old', 'Normal', '2026-01-01T08:00:00Z'],
      ['C-old', 'Critical', '2026-01-02T08:00:00Z'],
      ['U-new', 'Urgent', '2026-01-05T08:00:00Z'],
      ['N-new', 'Normal', '2026-01-06T08:00:00Z'],
      ['C-new', 'Critical', '2026-01-04T08:00:00Z'],
      ['U-old', 'Urgent', '2026-01-03T08:00:00Z'],
    ];
    for (const [label, urgency, at] of rows) {
      await db.query(
        `INSERT INTO rescue_reports (reporter_id, report_type, animal_type, location, description, contact_information, urgency, created_at)
         VALUES ($1, 'Stray', 'Dog', 'Uttara', $2, '01700000000', $3, $4);`,
        [owner.user.id, `${marker} ${label}`, urgency, at]
      );
    }
    const res = await anon().get(`/api/reports?search=${marker}`);
    const labels = res.body.reports.map((r) => r.description.split(' ')[1]);
    assert.deepEqual(labels, ['C-new', 'C-old', 'U-new', 'U-old', 'N-new', 'N-old']);
    const newest = await anon().get(`/api/reports?search=${marker}&sort=newest`);
    assert.deepEqual(newest.body.reports.map((r) => r.description.split(' ')[1]), ['N-new', 'U-new', 'C-new', 'U-old', 'C-old', 'N-old']);
  });
});

describe('FR-10 / FR-11: I Can Help offers and voluntary contact sharing', () => {
  const marker = `offer${Date.now()}`;
  let reporter;
  let volunteer;
  let outsider;
  let reportId;

  before(async () => {
    reporter = await newUser('offReporter');
    // The volunteer HAS a profile phone; it must never be exposed automatically.
    volunteer = await newUser('offVolunteer', { phone: '01999999999' });
    outsider = await newUser('offOutsider');
    reportId = (await reporter.agent.post('/api/reports').send(reportPayload(marker))).body.report.id;
  });

  test('FR-10.AC-03: a visitor must sign in before offering help', async () => {
    assert.equal((await anon().post(`/api/reports/${reportId}/offers`).send({ help_type: 'Rescue', message: 'Anonymous offer' })).status, 401);
  });

  test('FR-10: the message is required and the contact number is validated', async () => {
    assert.equal((await volunteer.agent.post(`/api/reports/${reportId}/offers`).send({ help_type: 'Rescue' })).status, 400);
    assert.equal((await volunteer.agent.post(`/api/reports/${reportId}/offers`).send({ help_type: 'Rescue', message: '  ' })).status, 400);
    const bad = await volunteer.agent.post(`/api/reports/${reportId}/offers`).send({ help_type: 'Rescue', message: 'I can help', contact_phone: 'call me!' });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.details.some((d) => d.field === 'contact_phone'));
  });

  test('FR-10.AC-01: offers are linked to the right volunteer and report (with and without a contact number)', async () => {
    const withPhone = await volunteer.agent.post(`/api/reports/${reportId}/offers`).send({ help_type: 'Transportation', message: 'I have a car', contact_phone: '+880 1711-000000' });
    assert.equal(withPhone.status, 201);
    assert.equal(withPhone.body.offer.volunteer_id, volunteer.user.id);
    assert.equal(withPhone.body.offer.report_id, reportId);
    assert.equal(withPhone.body.offer.contact_phone, '+880 1711-000000');

    const without = await volunteer.agent.post(`/api/reports/${reportId}/offers`).send({ help_type: 'Temporary Shelter', message: 'Can foster for a week', contact_phone: '' });
    assert.equal(without.status, 201);
    assert.equal(without.body.offer.contact_phone, null);
  });

  test('FR-11.AC-01 / AC-03: the reporter sees messages; contact only when supplied; no profile data', async () => {
    const res = await reporter.agent.get(`/api/reports/${reportId}/offers`);
    assert.equal(res.status, 200);
    const byType = Object.fromEntries(res.body.offers.map((o) => [o.help_type, o]));
    assert.equal(byType.Transportation.message, 'I have a car');
    assert.equal(byType.Transportation.contact_phone, '+880 1711-000000');
    assert.equal(byType['Temporary Shelter'].contact_phone, null, 'not fabricated');
    for (const o of res.body.offers) {
      assert.equal(o.volunteer_email, undefined);
      assert.equal(o.volunteer_phone, undefined);
      assert.ok(!JSON.stringify(o).includes('01999999999'), 'profile phone never exposed');
      assert.ok(!JSON.stringify(o).toLowerCase().includes(volunteer.email.toLowerCase()), 'profile email never exposed');
    }
  });

  test('FR-11.AC-02: the public timeline does not reveal which volunteers offered help', async () => {
    const pub = await anon().get(`/api/reports/${reportId}/updates`);
    const vol = pub.body.updates.filter((u) => u.event_type === 'Volunteer Responded');
    assert.ok(vol.length >= 2);
    for (const u of vol) {
      assert.equal(u.author_name, 'A volunteer');
      assert.equal(u.author_id, null);
      assert.ok(!u.description.includes('FR offVolunteer'));
    }
    const own = await reporter.agent.get(`/api/reports/${reportId}/updates`);
    assert.ok(own.body.updates.some((u) => u.event_type === 'Volunteer Responded' && u.author_name === 'FR offVolunteer'), 'reporter still sees who responded');
  });

  test('FR-11.AC-02: unrelated users and visitors cannot read private offer details', async () => {
    assert.equal((await outsider.agent.get(`/api/reports/${reportId}/offers`)).status, 403);
    assert.equal((await volunteer.agent.get(`/api/reports/${reportId}/offers`)).status, 403);
    assert.equal((await anon().get(`/api/reports/${reportId}/offers`)).status, 401);
  });

  test('privacy: the public report payload does not include the reporter account email', async () => {
    const pub = await anon().get(`/api/reports/${reportId}`);
    assert.equal(pub.body.report.reporter_email, undefined);
    const own = await reporter.agent.get(`/api/reports/${reportId}`);
    assert.equal(own.body.report.reporter_email, reporter.email.toLowerCase());
  });

  test("volunteer's own activity shows the report's published contact, not the reporter's profile phone", async () => {
    const res = await volunteer.agent.get('/api/users/me/offers');
    const mine = res.body.offers.filter((o) => o.report_id === reportId);
    assert.equal(mine.length, 2);
    assert.equal(mine[0].reporter_contact, '01700000000');
    assert.equal(mine[0].reporter_phone, undefined);
  });
});
