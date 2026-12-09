/**
 * FR-18 (report moderation), FR-05 AC-03 (hidden reports not public), FR-07 AC-01
 * (filters return only public reports) and FR-09 (moderation does not change status).
 */
const { describe, test, before } = require('node:test');
const assert = require('node:assert/strict');
const { newUser, adminAgent, anon, reportPayload } = require('./helpers/accounts');
const db = require('../src/config/db');

describe('FR-18 / FR-05 / FR-07: report moderation', () => {
  const marker = `mod${Date.now()}`;
  let userA;
  let userB;
  let admin;
  let reportId;
  let otherId;

  before(async () => {
    userA = await newUser('modA');
    userB = await newUser('modB');
    admin = await adminAgent();
    const r1 = await userA.agent.post('/api/reports').send(reportPayload(marker, { report_type: 'Stray', urgency: 'Urgent' }));
    assert.equal(r1.status, 201);
    reportId = r1.body.report.id;
    const r2 = await userA.agent.post('/api/reports').send(reportPayload(marker, { report_type: 'Found' }));
    otherId = r2.body.report.id;
  });

  const feedIds = async (query) => (await anon().get(`/api/reports?${query}`)).body.reports.map((r) => r.id);

  test('FR-18.AC-02: anonymous and ordinary users cannot use moderation endpoints', async () => {
    assert.equal((await anon().get('/api/admin/reports')).status, 401);
    assert.equal((await anon().patch(`/api/admin/reports/${reportId}/hide`)).status, 401);
    assert.equal((await userB.agent.get('/api/admin/reports')).status, 403);
    assert.equal((await userB.agent.patch(`/api/admin/reports/${reportId}/hide`)).status, 403);
    // The reporter (an ordinary user) cannot hide even their own report.
    assert.equal((await userA.agent.patch(`/api/admin/reports/${reportId}/hide`)).status, 403);
    // Ordinary users cannot set moderation fields through the normal edit endpoint either.
    const edit = await userA.agent.patch(`/api/reports/${reportId}`).send({ is_hidden: true, description: 'Updated description text' });
    assert.equal(edit.status, 200);
    const row = (await db.query('SELECT is_hidden FROM rescue_reports WHERE id = $1', [reportId])).rows[0];
    assert.equal(row.is_hidden, false);
  });

  test('FR-18.AC-01 / FR-05.AC-03 / FR-07.AC-01: hidden report disappears from feed, search, filters and details', async () => {
    assert.ok((await feedIds(`search=${marker}`)).includes(reportId));

    const hide = await admin.patch(`/api/admin/reports/${reportId}/hide`).send({ reason: 'Duplicate post' });
    assert.equal(hide.status, 200);
    assert.equal(hide.body.report.is_hidden, true);

    assert.ok(!(await feedIds('')).includes(reportId), 'not in unfiltered feed');
    assert.ok(!(await feedIds(`search=${marker}`)).includes(reportId), 'not in keyword search');
    assert.ok(!(await feedIds(`search=${marker}&report_type=Stray&status=Active&urgency=Urgent&area=Dhanmondi`)).includes(reportId), 'not in combined filters');
    assert.ok((await feedIds(`search=${marker}`)).includes(otherId), 'other visible report still listed');

    assert.equal((await anon().get(`/api/reports/${reportId}`)).status, 404);
    assert.equal((await userB.agent.get(`/api/reports/${reportId}`)).status, 404);
    assert.equal((await anon().get(`/api/reports/${reportId}/updates`)).status, 404);
    // No new offers can be attached to a hidden report.
    const offer = await userB.agent.post(`/api/reports/${reportId}/offers`).send({ help_type: 'Rescue', message: 'I can help today' });
    assert.equal(offer.status, 404);
  });

  test('FR-18.AC-03: hidden report stays accessible to administrators (and its reporter)', async () => {
    const list = await admin.get('/api/admin/reports?visibility=hidden');
    assert.equal(list.status, 200);
    const row = list.body.reports.find((r) => r.id === reportId);
    assert.ok(row, 'hidden report listed for admin');
    assert.equal(row.hidden_reason, 'Duplicate post');
    assert.ok(row.hidden_by_name);

    const detail = await admin.get(`/api/reports/${reportId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.report.is_hidden, true);
    assert.equal((await userA.agent.get(`/api/reports/${reportId}`)).status, 200, 'reporter can still see own report');
  });

  test('FR-09: moderation keeps rescue status, contents and related records unchanged', async () => {
    const r = (await db.query('SELECT status, description FROM rescue_reports WHERE id = $1', [reportId])).rows[0];
    assert.equal(r.status, 'Active');
    assert.equal(r.description, 'Updated description text');
    const updates = await db.query('SELECT COUNT(*)::int AS c FROM rescue_updates WHERE report_id = $1', [reportId]);
    assert.ok(updates.rows[0].c >= 1, 'timeline preserved');
  });

  test('FR-18.AC-03: restoring makes the report public again', async () => {
    const restore = await admin.patch(`/api/admin/reports/${reportId}/restore`);
    assert.equal(restore.status, 200);
    assert.equal(restore.body.report.is_hidden, false);
    assert.ok((await feedIds(`search=${marker}`)).includes(reportId));
    assert.equal((await anon().get(`/api/reports/${reportId}`)).status, 200);
    const row = (await db.query('SELECT hidden_at, hidden_by FROM rescue_reports WHERE id = $1', [reportId])).rows[0];
    assert.equal(row.hidden_at, null);
    assert.equal(row.hidden_by, null);
  });

  test('Phase 4 verification: admin marks Verified/Unverified; status and visibility unaffected; users blocked', async () => {
    const url = `/api/admin/reports/${reportId}/verification`;
    assert.equal((await anon().patch(url).send({ verification_status: 'Verified' })).status, 401);
    assert.equal((await userA.agent.patch(url).send({ verification_status: 'Verified' })).status, 403);
    // Ordinary users cannot set it through the normal edit endpoint either.
    await userA.agent.patch(`/api/reports/${reportId}`).send({ verification_status: 'Verified' });
    assert.equal((await anon().get(`/api/reports/${reportId}`)).body.report.verification_status, 'Unverified');

    assert.equal((await admin.patch(url).send({ verification_status: 'Maybe' })).status, 400);
    const ok = await admin.patch(url).send({ verification_status: 'Verified' });
    assert.equal(ok.status, 200);
    const pub = (await anon().get(`/api/reports/${reportId}`)).body.report;
    assert.equal(pub.verification_status, 'Verified');
    assert.equal(pub.status, 'Active');
    const feed = (await anon().get(`/api/reports?search=${marker}`)).body.reports.find((r) => r.id === reportId);
    assert.equal(feed.verification_status, 'Verified', 'indicator available in feed');
    assert.equal((await admin.patch(url).send({ verification_status: 'Unverified' })).body.report.verification_status, 'Unverified');
    assert.equal((await admin.patch('/api/admin/reports/00000000-0000-0000-0000-000000000000/verification').send({ verification_status: 'Verified' })).status, 404);
  });

  test('Phase 4 dashboard: admin-only summary with consistent counts', async () => {
    assert.equal((await anon().get('/api/admin/dashboard')).status, 401);
    assert.equal((await userB.agent.get('/api/admin/dashboard')).status, 403);
    const res = await admin.get('/api/admin/dashboard');
    assert.equal(res.status, 200);
    const s = res.body.summary;
    for (const k of ['reports_total', 'reports_active', 'reports_resolved', 'reports_hidden', 'users_total', 'clinics_total', 'articles_published']) {
      assert.equal(typeof s[k], 'number', k);
    }
    assert.ok(s.reports_total >= s.reports_active + s.reports_resolved);
    assert.ok(s.users_total >= 3);
    assert.ok(s.articles_published >= 6);
    // Other suites insert reports concurrently, so compare against counts taken around the request.
    const after = (await db.query('SELECT COUNT(*)::int c FROM rescue_reports')).rows[0].c;
    assert.ok(s.reports_total <= after && s.reports_total >= 2, 'consistent with the database');
    assert.ok(Array.isArray(res.body.recentReports) && res.body.recentReports.length <= 5);
  });

  test('moderation endpoints return 404 for unknown or malformed ids', async () => {
    assert.equal((await admin.patch('/api/admin/reports/00000000-0000-0000-0000-000000000000/hide')).status, 404);
    assert.equal((await admin.patch('/api/admin/reports/not-a-uuid/hide')).status, 404);
  });
});
