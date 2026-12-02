const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

describe('Phase 3: Pet Health Management & Veterinary Services Suite (Member 3)', () => {
  const ownerAgent = request.agent(app);
  const otherUserAgent = request.agent(app);
  let createdPetId;
  let testRecordId;
  let seededClinicId;

  before(async () => {
    // 1. Log in Demo User (acts as pet owner)
    await ownerAgent.post('/api/auth/login').send({
      email: 'demo@pawpal.com',
      password: 'Password123!',
    });

    // 2. Register and log in a second regular user (to test ownership security)
    const otherEmail = `test_other_${Date.now()}@pawpal.com`;
    await otherUserAgent.post('/api/auth/register').send({
      name: 'Other Regular User',
      email: otherEmail,
      password: 'Password123!',
      phone: '01800000099',
      area: 'Mirpur, Dhaka',
    });
  });

  describe('1. Pet Profile CRUD & Strict Ownership Security', () => {
    test('rejects unauthenticated pet creation with 401', async () => {
      const res = await request(app).post('/api/pets').send({
        name: 'Shadow',
        animal_type: 'Cat',
      });
      assert.equal(res.status, 401);
    });

    test('rejects pet creation with missing required fields with 400', async () => {
      const res = await ownerAgent.post('/api/pets').send({
        breed: 'Persian',
      });
      assert.equal(res.status, 400);
      assert.ok(res.body.error);
    });

    test('allows authenticated user to register a new pet profile', async () => {
      const res = await ownerAgent.post('/api/pets').send({
        name: 'Simba',
        animal_type: 'Cat',
        breed: 'Persian Mix',
        date_of_birth: '2023-05-10',
        gender: 'Male',
        additional_information: 'Allergic to certain fish treats.',
      });
      assert.equal(res.status, 201);
      assert.ok(res.body.pet);
      assert.equal(res.body.pet.name, 'Simba');
      assert.equal(res.body.pet.animal_type, 'Cat');
      createdPetId = res.body.pet.id;
    });

    test('retrieves all pets owned by the authenticated user', async () => {
      const res = await ownerAgent.get('/api/pets');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.pets));
      assert.ok(res.body.pets.some(p => p.id === createdPetId));
    });

    test('allows owner to retrieve pet details by ID', async () => {
      const res = await ownerAgent.get(`/api/pets/${createdPetId}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.pet.id, createdPetId);
      assert.equal(res.body.pet.name, 'Simba');
    });

    test('strictly blocks non-owner from accessing pet details with 403 Forbidden', async () => {
      const res = await otherUserAgent.get(`/api/pets/${createdPetId}`);
      assert.equal(res.status, 403);
      assert.match(res.body.error, /forbidden|own this pet/i);
    });

    test('strictly blocks non-owner from updating pet profile with 403 Forbidden', async () => {
      const res = await otherUserAgent.patch(`/api/pets/${createdPetId}`).send({
        name: 'Hacked Pet Name',
      });
      assert.equal(res.status, 403);
    });

    test('strictly blocks non-owner from deleting pet profile with 403 Forbidden', async () => {
      const res = await otherUserAgent.delete(`/api/pets/${createdPetId}`);
      assert.equal(res.status, 403);
    });

    test('allows owner to update pet profile details', async () => {
      const res = await ownerAgent.patch(`/api/pets/${createdPetId}`).send({
        breed: 'Purebred Persian',
        additional_information: 'Updated care notes.',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.pet.breed, 'Purebred Persian');
    });
  });

  describe('2. Pet Health Records CRUD & Category Validation', () => {
    test('rejects health record with invalid record_category with 400', async () => {
      const res = await ownerAgent.post(`/api/pets/${createdPetId}/health-records`).send({
        record_category: 'DentalSurgery', // invalid
        item_name: 'Teeth Cleaning',
        administered_date: '2026-01-10',
      });
      assert.equal(res.status, 400);
      assert.ok(res.body.details || res.body.error);
    });

    test('strictly blocks non-owner from adding a health record to someone else pet with 403', async () => {
      const res = await otherUserAgent.post(`/api/pets/${createdPetId}/health-records`).send({
        record_category: 'Vaccination',
        item_name: 'Rabies Shot',
        administered_date: '2026-02-01',
      });
      assert.equal(res.status, 403);
    });

    test('allows owner to add a valid Vaccination health record', async () => {
      const res = await ownerAgent.post(`/api/pets/${createdPetId}/health-records`).send({
        record_category: 'Vaccination',
        item_name: 'Rabies Core Vaccine',
        administered_date: '2025-11-20',
        next_due_date: '2026-11-20',
        notes: 'Administered at Central Vet Clinic. No adverse reactions.',
      });
      assert.equal(res.status, 201);
      assert.ok(res.body.record);
      assert.equal(res.body.record.record_category, 'Vaccination');
      testRecordId = res.body.record.id;
    });

    test('allows owner to add a Medication and a Deworming record', async () => {
      const medRes = await ownerAgent.post(`/api/pets/${createdPetId}/health-records`).send({
        record_category: 'Medication',
        item_name: 'Eye Drop Antibiotic',
        administered_date: '2026-03-01',
        notes: 'Twice daily for 7 days.',
      });
      assert.equal(medRes.status, 201);

      const dewormRes = await ownerAgent.post(`/api/pets/${createdPetId}/health-records`).send({
        record_category: 'Deworming',
        item_name: 'Pyrantel Pamoate',
        administered_date: '2026-02-15',
        next_due_date: '2026-05-15',
      });
      assert.equal(dewormRes.status, 201);
    });

    test('allows owner to retrieve all health records for their pet', async () => {
      const res = await ownerAgent.get(`/api/pets/${createdPetId}/health-records`);
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.records));
      assert.ok(res.body.records.length >= 3);
    });

    test('strictly blocks non-owner from viewing pet health records with 403', async () => {
      const res = await otherUserAgent.get(`/api/pets/${createdPetId}/health-records`);
      assert.equal(res.status, 403);
    });

    test('allows owner to edit an existing health record', async () => {
      const res = await ownerAgent
        .patch(`/api/pets/${createdPetId}/health-records/${testRecordId}`)
        .send({
          notes: 'Updated: Annual booster verified by Dr. Hasan.',
        });
      assert.equal(res.status, 200);
      assert.equal(res.body.record.notes, 'Updated: Annual booster verified by Dr. Hasan.');
    });

    test('allows owner to delete an existing health record', async () => {
      const res = await ownerAgent.delete(
        `/api/pets/${createdPetId}/health-records/${testRecordId}`
      );
      assert.equal(res.status, 200);
      assert.equal(res.body.message, 'Health record deleted successfully');
    });
  });

  describe('3. Automated Health Reminders Engine', () => {
    test('rejects unauthenticated access to /api/reminders with 401', async () => {
      const res = await request(app).get('/api/reminders');
      assert.equal(res.status, 401);
    });

    test('correctly categorizes reminders into Overdue, Due Today, and Upcoming', async () => {
      const res = await ownerAgent.get('/api/reminders');
      assert.equal(res.status, 200);
      assert.ok(res.body.summary);
      assert.ok(Array.isArray(res.body.overdue));
      assert.ok(Array.isArray(res.body.dueToday));
      assert.ok(Array.isArray(res.body.upcoming));
      assert.ok(Array.isArray(res.body.reminders));

      // Check seeded Milo/Bruno data
      // Overdue record check
      assert.ok(res.body.summary.overdueCount >= 1, 'Should have at least 1 overdue reminder');
      assert.ok(
        res.body.overdue.every(r => r.reminder_status === 'Overdue' && r.days_until_due < 0)
      );

      // Due Today check
      assert.ok(res.body.summary.dueTodayCount >= 1, 'Should have at least 1 due today reminder');
      assert.ok(
        res.body.dueToday.every(r => r.reminder_status === 'Due Today' && r.days_until_due === 0)
      );

      // Upcoming check (due in <= 7 days)
      assert.ok(res.body.summary.upcomingCount >= 1, 'Should have at least 1 upcoming reminder');
      assert.ok(
        res.body.upcoming.every(
          r => r.reminder_status === 'Upcoming' && r.days_until_due > 0 && r.days_until_due <= 7
        )
      );
    });

    test('enforces reminder confidentiality (different user sees zero of Demo User reminders)', async () => {
      const res = await otherUserAgent.get('/api/reminders');
      assert.equal(res.status, 200);
      assert.equal(res.body.reminders.length, 0);
      assert.equal(res.body.summary.totalActive, 0);
    });
  });

  describe('4. Veterinary Clinic Directory & Filter APIs', () => {
    test('publicly retrieves directory of veterinary clinics', async () => {
      const res = await request(app).get('/api/clinics');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.clinics));
      assert.ok(res.body.clinics.length >= 4);
      seededClinicId = res.body.clinics[0].id;
    });

    test('searches clinics by keyword query', async () => {
      const res = await request(app).get('/api/clinics?search=Central');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.clinics));
      assert.ok(res.body.clinics.some(c => c.name.includes('Central')));
    });

    test('filters clinics by area (e.g. Dhanmondi)', async () => {
      const res = await request(app).get('/api/clinics?area=Dhanmondi');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.clinics));
      assert.ok(res.body.clinics.length >= 1);
      assert.ok(res.body.clinics.every(c => c.area.toLowerCase().includes('dhanmondi')));
    });

    test('filters clinics by 24/7 emergency service availability', async () => {
      const res = await request(app).get('/api/clinics?emergency=true');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.clinics));
      assert.ok(res.body.clinics.every(c => c.emergency_available === true));
    });

    test('retrieves single clinic details by valid ID', async () => {
      const res = await request(app).get(`/api/clinics/${seededClinicId}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.clinic);
      assert.equal(res.body.clinic.id, seededClinicId);
      assert.ok(res.body.clinic.services);
      assert.ok(res.body.clinic.phone);
    });

    test('returns 404 for non-existent clinic ID', async () => {
      const res = await request(app).get('/api/clinics/00000000-0000-0000-0000-000000000000');
      assert.equal(res.status, 404);
      assert.equal(res.body.error, 'Veterinary clinic not found');
    });
  });

  describe('5. Cascade Deletion Integrity', () => {
    test('deleting a pet profile cascades and cleans up associated health records', async () => {
      // 1. Delete the created test pet
      const delRes = await ownerAgent.delete(`/api/pets/${createdPetId}`);
      assert.equal(delRes.status, 200);

      // 2. Pet should not exist
      const petRes = await ownerAgent.get(`/api/pets/${createdPetId}`);
      assert.equal(petRes.status, 404);

      // 3. Health records for this pet should return 404
      const healthRes = await ownerAgent.get(`/api/pets/${createdPetId}/health-records`);
      assert.equal(healthRes.status, 404);
    });
  });
});
