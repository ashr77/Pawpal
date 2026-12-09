/**
 * FR-14 (pet profiles), FR-15 (health records + strict dates), FR-16 (reminders in Asia/Dhaka).
 * The clock is frozen with setClockForTests, so results never depend on when the suite runs.
 */
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, newUser, anon, PASSWORD } = require('./helpers/accounts');
const dates = require('../src/utils/dates');

describe('unit: calendar-date helpers', () => {
  test('isValidCalendarDate accepts real dates and rejects impossible or malformed ones', () => {
    for (const ok of ['2026-12-09', '2024-02-29', '2000-02-29', '2026-01-31', '2026-04-30']) assert.ok(dates.isValidCalendarDate(ok), ok);
    for (const bad of ['2026-02-30', '2025-02-29', '1900-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-5', '09/12/2026', '2026-12-09T00:00:00Z', 'abcd', '', null, 20261209]) {
      assert.ok(!dates.isValidCalendarDate(bad), String(bad));
    }
  });

  test('todayInBusinessZone uses Asia/Dhaka, not UTC', () => {
    // 20:00 UTC on 31 Dec = 02:00 on 1 Jan in Dhaka (UTC+6).
    assert.equal(dates.todayInBusinessZone(new Date('2026-12-31T20:00:00Z')), '2027-01-01');
    assert.equal(dates.todayInBusinessZone(new Date('2026-12-31T17:59:59Z')), '2026-12-31');
    assert.equal(dates.todayInBusinessZone(new Date('2026-12-31T18:00:00Z')), '2027-01-01');
  });

  test('classifyDueDate boundaries (yesterday/today/tomorrow/+3/+7/+8, month and leap-year edges)', () => {
    const t = '2027-01-01';
    assert.deepEqual(dates.classifyDueDate('2026-12-31', t), { status: 'Overdue', days: -1 });
    assert.deepEqual(dates.classifyDueDate('2027-01-01', t), { status: 'Due Today', days: 0 });
    assert.deepEqual(dates.classifyDueDate('2027-01-02', t), { status: 'Upcoming', days: 1 });
    assert.deepEqual(dates.classifyDueDate('2027-01-04', t), { status: 'Upcoming', days: 3 });
    assert.deepEqual(dates.classifyDueDate('2027-01-08', t), { status: 'Upcoming', days: 7 });
    assert.deepEqual(dates.classifyDueDate('2027-01-09', t), { status: 'Future', days: 8 });
    assert.equal(dates.classifyDueDate('2028-03-07', '2028-02-29').status, 'Upcoming'); // leap day + 7
    assert.equal(dates.classifyDueDate('2028-03-08', '2028-02-29').status, 'Future');
    assert.equal(dates.addDays('2027-02-28', 1), '2027-03-01');
  });
});

describe('FR-14 / FR-15 / FR-16: pets, health records and reminders', () => {
  let owner;
  let other;
  let petA;
  let petB;

  before(async () => {
    owner = await newUser('petOwner');
    other = await newUser('petOther');
  });
  after(() => dates.setClockForTests(null));

  test('FR-14.AC-01: an owner can create and later edit two separate pets', async () => {
    const a = await owner.agent.post('/api/pets').send({ name: 'Milo', animal_type: 'Cat', breed: 'Deshi', date_of_birth: '2024-02-29' });
    const b = await owner.agent.post('/api/pets').send({ name: 'Bruno', animal_type: 'Dog' });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    petA = a.body.pet.id;
    petB = b.body.pet.id;
    assert.equal(a.body.pet.date_of_birth, '2024-02-29', 'date returned exactly as entered (no one-day shift)');
    assert.equal((await owner.agent.patch(`/api/pets/${petB}`).send({ breed: 'Local mix', date_of_birth: '2023-06-01' })).status, 200);
    const list = (await owner.agent.get('/api/pets')).body.pets;
    assert.equal(list.length, 2);
    assert.equal(list.find((p) => p.id === petB).date_of_birth, '2023-06-01');
  });

  test('FR-14/FR-15: impossible, malformed and future birth dates are rejected', async () => {
    for (const dob of ['2026-02-30', 'yesterday', '2099-01-01']) {
      const res = await owner.agent.post('/api/pets').send({ name: 'Bad', animal_type: 'Cat', date_of_birth: dob });
      assert.equal(res.status, 400, dob);
      assert.ok(res.body.details.some((d) => d.field === 'date_of_birth'));
    }
    assert.equal((await owner.agent.patch(`/api/pets/${petA}`).send({ date_of_birth: '' })).status, 200, 'clearing is allowed');
    assert.equal((await owner.agent.get(`/api/pets/${petA}`)).body.pet.date_of_birth, null);
  });

  test('FR-14.AC-03: other ordinary users cannot read or change private pet profiles', async () => {
    assert.equal((await other.agent.get(`/api/pets/${petA}`)).status, 403);
    assert.equal((await other.agent.patch(`/api/pets/${petA}`).send({ name: 'Stolen' })).status, 403);
    assert.equal((await other.agent.delete(`/api/pets/${petA}`)).status, 403);
    assert.equal((await other.agent.get('/api/pets')).body.pets.length, 0);
    assert.equal((await anon().get('/api/pets')).status, 401);
  });

  test('FR-15.AC-01: all three categories are saved for the correct pet', async () => {
    const add = (pet, body) => owner.agent.post(`/api/pets/${pet}/health-records`).send(body);
    assert.equal((await add(petA, { record_category: 'Vaccination', item_name: 'Rabies', administered_date: '2026-12-01', next_due_date: '2027-12-01' })).status, 201);
    assert.equal((await add(petA, { record_category: 'Medication', item_name: 'Antibiotic course', administered_date: '2026-12-02' })).status, 201);
    assert.equal((await add(petB, { record_category: 'Deworming', item_name: 'Dewormer', administered_date: '2026-11-15', next_due_date: '2027-02-15', notes: 'with food' })).status, 201);
    const recsA = (await owner.agent.get(`/api/pets/${petA}/health-records`)).body.records;
    const recsB = (await owner.agent.get(`/api/pets/${petB}/health-records`)).body.records;
    assert.deepEqual(recsA.map((r) => r.record_category).sort(), ['Medication', 'Vaccination']);
    assert.deepEqual(recsB.map((r) => r.record_category), ['Deworming']);
    assert.equal(recsB[0].administered_date, '2026-11-15', 'DATE returned as YYYY-MM-DD, no shift');
    assert.equal(recsB[0].next_due_date, '2027-02-15');
  });

  test('FR-15.AC-03: invalid dates are rejected with readable errors and nothing is saved', async () => {
    const add = (body) => owner.agent.post(`/api/pets/${petA}/health-records`).send({ record_category: 'Vaccination', item_name: 'Bad date', ...body });
    const cases = [
      { administered_date: '2026-02-30' },
      { administered_date: '2025-02-29' },
      { administered_date: '30-12-2026' },
      { administered_date: '' },
      { administered_date: '2026-12-01', next_due_date: '2026-13-01' },
      { administered_date: '2026-12-01', next_due_date: '2026-11-30' },
    ];
    for (const c of cases) {
      const res = await add(c);
      assert.equal(res.status, 400, JSON.stringify(c));
      assert.ok(res.body.details[0].message.length > 5);
    }
    assert.equal((await add({ administered_date: '2024-02-29' })).status, 201, 'leap day is valid');
    const names = (await owner.agent.get(`/api/pets/${petA}/health-records`)).body.records.filter((r) => r.item_name === 'Bad date');
    assert.equal(names.length, 1, 'only the valid leap-day record was saved');
  });

  test('FR-15.AC-02 / AC-03: owner edits and deletes; another account cannot access records', async () => {
    const rec = (await owner.agent.get(`/api/pets/${petA}/health-records`)).body.records.find((r) => r.item_name === 'Bad date');
    assert.equal((await other.agent.get(`/api/pets/${petA}/health-records`)).status, 403);
    assert.equal((await other.agent.patch(`/api/pets/${petA}/health-records/${rec.id}`).send({ item_name: 'x' })).status, 403);
    assert.equal((await other.agent.delete(`/api/pets/${petA}/health-records/${rec.id}`)).status, 403);
    const upd = await owner.agent.patch(`/api/pets/${petA}/health-records/${rec.id}`).send({ item_name: 'Leap-day vaccine' });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.record.administered_date, '2024-02-29');
    assert.equal((await owner.agent.patch(`/api/pets/${petA}/health-records/${rec.id}`).send({ next_due_date: '2024-01-01' })).status, 400, 'due before given rejected on edit');
    assert.equal((await owner.agent.delete(`/api/pets/${petA}/health-records/${rec.id}`)).status, 200);
    assert.ok(!(await owner.agent.get(`/api/pets/${petA}/health-records`)).body.records.some((r) => r.id === rec.id));
  });

  describe('FR-16: reminders use the Asia/Dhaka calendar day', () => {
    let r;
    const ids = {};
    const statusOf = (body, id) => {
      const all = body.allReminders.find((x) => x.id === id);
      return all ? all.reminder_status : 'absent';
    };

    before(async () => {
      r = await newUser('reminders');
      const pet = (await r.agent.post('/api/pets').send({ name: 'Tiger', animal_type: 'Cat' })).body.pet.id;
      const due = {
        yesterday: '2026-12-31',
        today: '2027-01-01',
        tomorrow: '2027-01-02',
        plus3: '2027-01-04',
        plus7: '2027-01-08',
        plus8: '2027-01-09',
        none: null,
      };
      for (const [k, d] of Object.entries(due)) {
        const res = await r.agent.post(`/api/pets/${pet}/health-records`).send({ record_category: 'Vaccination', item_name: k, administered_date: '2026-12-01', next_due_date: d });
        assert.equal(res.status, 201);
        ids[k] = res.body.record.id;
        ids.pet = pet;
      }
      // 20:00 UTC on 31 Dec 2026 is already 1 Jan 2027 (02:00) in Dhaka: tests the UTC/Dhaka gap and the year boundary.
      dates.setClockForTests('2026-12-31T20:00:00Z');
    });

    test('FR-16.AC-01 / AC-02: yesterday Overdue, today Due Today, +1/+3/+7 Upcoming, +8 not active, no date absent', async () => {
      const res = await r.agent.get('/api/reminders');
      assert.equal(res.status, 200);
      assert.equal(res.body.today, '2027-01-01');
      assert.equal(res.body.timeZone, 'Asia/Dhaka');
      assert.equal(statusOf(res.body, ids.yesterday), 'Overdue', '31 Dec is Overdue even though it is still 31 Dec in UTC');
      assert.equal(statusOf(res.body, ids.today), 'Due Today');
      assert.equal(statusOf(res.body, ids.tomorrow), 'Upcoming');
      assert.equal(statusOf(res.body, ids.plus3), 'Upcoming');
      assert.equal(statusOf(res.body, ids.plus7), 'Upcoming');
      assert.equal(statusOf(res.body, ids.plus8), 'Future');
      assert.ok(!res.body.reminders.some((x) => x.id === ids.plus8), '+8 days is not an active reminder');
      assert.equal(statusOf(res.body, ids.none), 'absent');
      assert.deepEqual(res.body.summary, { overdueCount: 1, dueTodayCount: 1, upcomingCount: 3, totalActive: 5 });
    });

    test('FR-16.AC-03: editing, clearing and deleting update the reminders', async () => {
      const path = (id) => `/api/pets/${ids.pet}/health-records/${id}`;
      await r.agent.patch(path(ids.plus8)).send({ next_due_date: '2027-01-03' });
      await r.agent.patch(path(ids.tomorrow)).send({ next_due_date: '' });
      await r.agent.delete(path(ids.yesterday));
      const res = await r.agent.get('/api/reminders');
      assert.equal(statusOf(res.body, ids.plus8), 'Upcoming', 'moved into the 7-day window');
      assert.equal(statusOf(res.body, ids.tomorrow), 'absent', 'cleared due date removes reminder');
      assert.equal(statusOf(res.body, ids.yesterday), 'absent', 'deleted record removes reminder');
      assert.equal(res.body.summary.overdueCount, 0);
    });

    test('FR-16: month boundary (28 Feb UTC evening = 1 Mar in Dhaka)', async () => {
      const pet = ids.pet;
      const add = async (d) => (await r.agent.post(`/api/pets/${pet}/health-records`).send({ record_category: 'Deworming', item_name: `m${d}`, administered_date: '2027-01-01', next_due_date: d })).body.record.id;
      const feb28 = await add('2027-02-28');
      const mar1 = await add('2027-03-01');
      const mar8 = await add('2027-03-08');
      const mar9 = await add('2027-03-09');
      dates.setClockForTests('2027-02-28T19:00:00Z');
      const res = await r.agent.get('/api/reminders');
      assert.equal(res.body.today, '2027-03-01');
      assert.equal(statusOf(res.body, feb28), 'Overdue');
      assert.equal(statusOf(res.body, mar1), 'Due Today');
      assert.equal(statusOf(res.body, mar8), 'Upcoming');
      assert.equal(statusOf(res.body, mar9), 'Future');
    });

    test('FR-16.AC-03: reminders are private to their owner', async () => {
      const res = await other.agent.get('/api/reminders');
      assert.equal(res.status, 200);
      assert.equal(res.body.allReminders.length, 0);
      assert.equal((await anon().get('/api/reminders')).status, 401);
    });
  });

  test('FR-14.AC-02: profiles and records persist after logout and a new login', async () => {
    assert.equal((await owner.agent.post('/api/auth/logout')).status, 200);
    assert.equal((await owner.agent.get('/api/pets')).status, 401);
    const fresh = request.agent(app);
    assert.equal((await fresh.post('/api/auth/login').send({ email: owner.email, password: PASSWORD })).status, 200);
    const pets = (await fresh.get('/api/pets')).body.pets;
    assert.deepEqual(pets.map((p) => p.name).sort(), ['Bruno', 'Milo']);
    const recs = (await fresh.get(`/api/pets/${petB}/health-records`)).body.records;
    assert.equal(recs[0].item_name, 'Dewormer');
  });
});
