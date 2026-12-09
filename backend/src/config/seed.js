const bcrypt = require('bcrypt');
const { pool } = require('./db');
const { seedArticles } = require('./seed-articles');

async function seed() {
  const client = await pool.connect();
  try {
    console.log('🌱 Starting database seeding...');
    await client.query('BEGIN');

    const saltRounds = 10;
    const userPass = await bcrypt.hash('Password123!', saltRounds);
    const adminPass = await bcrypt.hash('Admin123!', saltRounds);

    // Insert or update demo regular user
    const userRes = await client.query(
      `INSERT INTO users (name, email, password_hash, phone, area, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO UPDATE SET 
         name = EXCLUDED.name,
         password_hash = EXCLUDED.password_hash,
         phone = EXCLUDED.phone,
         area = EXCLUDED.area,
         role = EXCLUDED.role
       RETURNING id;`,
      ['Demo User', 'demo@pawpal.com', userPass, '01700000001', 'Dhanmondi, Dhaka', 'USER']
    );
    const userId = userRes.rows[0].id;

    // Insert or update demo admin user
    await client.query(
      `INSERT INTO users (name, email, password_hash, phone, area, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO UPDATE SET 
         name = EXCLUDED.name,
         password_hash = EXCLUDED.password_hash,
         phone = EXCLUDED.phone,
         area = EXCLUDED.area,
         role = EXCLUDED.role
       RETURNING id;`,
      ['Admin User', 'admin@pawpal.com', adminPass, '01700000002', 'Banani, Dhaka', 'ADMIN']
    );

    // Insert sample rescue reports if none exist
    const countRes = await client.query('SELECT COUNT(*) FROM rescue_reports;');
    let firstReportId;
    if (parseInt(countRes.rows[0].count, 10) === 0) {
      const reportsRes = await client.query(
        `INSERT INTO rescue_reports 
          (reporter_id, report_type, animal_type, image_url, location, description, animal_condition, contact_information, urgency, status, verification_status)
         VALUES 
          ($1, 'Injured', 'Cat', '', 'Road 8A, Dhanmondi, Dhaka', 'Found a young stray cat with an injured front leg near Dhanmondi lake. Seems dehydrated.', 'Limping and unable to walk properly', '01700000001', 'Critical', 'Active', 'Verified'),
          ($1, 'Abandoned', 'Dog', '', 'Mirpur 10 roundabout, Dhaka', 'Puppy left in a cardboard box near the bus station. Looking for immediate shelter.', 'Healthy but visibly scared and cold', '01700000001', 'Urgent', 'Active', 'Unverified')
         RETURNING id;`,
        [userId]
      );
      firstReportId = reportsRes.rows[0].id;
      console.log('✅ Sample rescue reports inserted.');
    } else {
      const existing = await client.query('SELECT id FROM rescue_reports LIMIT 1;');
      firstReportId = existing.rows[0].id;
    }

    // Insert sample rescue timeline updates if none exist
    const updateCountRes = await client.query('SELECT COUNT(*) FROM rescue_updates;');
    if (parseInt(updateCountRes.rows[0].count, 10) === 0 && firstReportId) {
      await client.query(
        `INSERT INTO rescue_updates (report_id, author_id, event_type, description)
         VALUES 
          ($1, $2, 'Reported', 'Emergency rescue case published to PawPal feed.'),
          ($1, $2, 'Volunteer Responded', 'Local responder contacted the reporter to arrange safe transport.');`,
        [firstReportId, userId]
      );
      console.log('✅ Sample rescue timeline updates inserted.');
    }

    // Insert sample volunteer help offers if none exist
    const offerCountRes = await client.query('SELECT COUNT(*) FROM help_offers;');
    if (parseInt(offerCountRes.rows[0].count, 10) === 0 && firstReportId) {
      // Admin user offers transportation to Demo User's report
      const adminRes = await client.query("SELECT id FROM users WHERE email = 'admin@pawpal.com';");
      const adminId = adminRes.rows[0]?.id;
      if (adminId) {
        await client.query(
          `INSERT INTO help_offers (report_id, volunteer_id, help_type, message, status)
           VALUES 
            ($1, $2, 'Transportation', 'I have a pet carrier and vehicle available to take the cat to a nearby vet.', 'Pending');`,
          [firstReportId, adminId]
        );
        console.log('✅ Sample volunteer assistance offer inserted.');
      }
    }

    // Insert sample pets for Demo User if none exist
    const petCountRes = await client.query('SELECT COUNT(*) FROM pets;');
    let miloId;
    let brunoId;
    if (parseInt(petCountRes.rows[0].count, 10) === 0) {
      const petRes = await client.query(
        `INSERT INTO pets (owner_id, name, animal_type, breed, date_of_birth, gender, additional_information)
         VALUES 
          ($1, 'Milo', 'Cat', 'Domestic Shorthair', CURRENT_DATE - INTERVAL '2 years', 'Male', 'Friendly indoor ginger tabby with a gentle demeanor.'),
          ($1, 'Bruno', 'Dog', 'German Shepherd', CURRENT_DATE - INTERVAL '1 year', 'Male', 'Energetic and playful dog, loves daily park runs.')
         RETURNING id, name;`,
        [userId]
      );
      miloId = petRes.rows.find(p => p.name === 'Milo')?.id;
      brunoId = petRes.rows.find(p => p.name === 'Bruno')?.id;
      console.log('✅ Sample pets inserted for Demo User.');
    } else {
      const existingPets = await client.query('SELECT id, name FROM pets LIMIT 2;');
      miloId = existingPets.rows[0]?.id;
      brunoId = existingPets.rows[1]?.id || miloId;
    }

    // Insert sample pet health records if none exist
    const recordCountRes = await client.query('SELECT COUNT(*) FROM pet_health_records;');
    if (parseInt(recordCountRes.rows[0].count, 10) === 0 && miloId) {
      await client.query(
        `INSERT INTO pet_health_records (pet_id, record_category, item_name, administered_date, next_due_date, notes)
         VALUES 
          -- Milo's Records:
          -- 1. Overdue record (due 10 days ago)
          ($1, 'Vaccination', 'Rabies Booster Vaccine', CURRENT_DATE - INTERVAL '1 year 10 days', CURRENT_DATE - INTERVAL '10 days', 'Annual rabies booster required by local veterinary guidelines.'),
          -- 2. Due Today record
          ($1, 'Deworming', 'Routine Broad-Spectrum Dewormer', CURRENT_DATE - INTERVAL '3 months', CURRENT_DATE, 'Quarterly deworming tablet given with food.'),
          -- 3. Upcoming record (due in 4 days)
          ($1, 'Vaccination', 'Feline Tricat Core Vaccine', CURRENT_DATE - INTERVAL '361 days', CURRENT_DATE + INTERVAL '4 days', 'Annual booster for FPV, FHV, and FCV.'),
          -- Bruno's Records:
          -- 4. Overdue record (due 5 days ago)
          ($2, 'Deworming', 'Drontal Plus Dewormer', CURRENT_DATE - INTERVAL '6 months 5 days', CURRENT_DATE - INTERVAL '5 days', 'Bi-annual broad spectrum deworming.'),
          -- 5. Future record (> 7 days away)
          ($2, 'Medication', 'NexGard Flea & Tick Prevention', CURRENT_DATE - INTERVAL '15 days', CURRENT_DATE + INTERVAL '15 days', 'Monthly chewable tablet for ectoparasite prevention.');`,
        [miloId, brunoId]
      );
      console.log('✅ Sample pet health records inserted with Overdue, Due Today, and Upcoming due dates.');
    }

    // Insert sample veterinary clinics in Dhaka if none exist
    const clinicCountRes = await client.query('SELECT COUNT(*) FROM clinics;');
    if (parseInt(clinicCountRes.rows[0].count, 10) === 0) {
      await client.query(
        `INSERT INTO clinics (name, address, area, phone, opening_hours, services, emergency_available, approximate_cost)
         VALUES 
          ('Central Veterinary Hospital', '48 Kazi Nazrul Islam Avenue, Mohakhali, Dhaka', 'Mohakhali', '01711000001', '24/7 (Always Open)', 'Emergency Trauma, General Surgery, Diagnostics, Inpatient Care, Vaccinations', true, '৳200 - ৳500'),
          ('Pet Care Clinic Dhanmondi', 'House 24, Road 7, Dhanmondi, Dhaka', 'Dhanmondi', '01811000002', '10:00 AM - 09:00 PM', 'Routine Health Examinations, Vaccinations, Deworming, Dental Scaling, Grooming', false, '৳500 - ৳1000'),
          ('Gulshan Animal Hospital & Emergency Care', 'House 12, Road 113, Gulshan 2, Dhaka', 'Gulshan', '01911000003', '24/7 (Always Open)', '24/7 Critical Emergency Care, Orthopedic Surgery, Digital X-Ray, Blood Diagnostics, ICU', true, '৳1000 - ৳2500'),
          ('Uttara Pet Care & Surgery Centre', 'Sector 11, Road 4, Uttara, Dhaka', 'Uttara', '01611000004', '09:00 AM - 10:00 PM', 'Spay/Neuter Surgery, Vaccinations, Microchipping, General Consultations', false, '৳400 - ৳800'),
          ('Mirpur Veterinary Clinic', 'Section 2, Block D, Mirpur, Dhaka', 'Mirpur', '01511000005', '10:00 AM - 08:00 PM', 'General Consultation, Deworming, Rabies Shots, Nutritional Counseling', false, '৳300 - ৳600'),
          ('Banani Pet Hospital', 'Road 11, Block E, Banani, Dhaka', 'Banani', '01722000006', '09:00 AM - 11:00 PM', 'Ultrasonography, Dermatology, Vaccinations, Minor Surgeries, Emergency First Aid', true, '৳800 - ৳1800');`
      );
      console.log('✅ Sample veterinary clinics in Dhaka inserted.');
    }

    // Knowledge Hub example articles (FR-17); inserts only articles that are missing.
    const adminRow = await client.query("SELECT id FROM users WHERE email = 'admin@pawpal.com';");
    const articleCount = await seedArticles(client, adminRow.rows[0] ? adminRow.rows[0].id : null);
    console.log('✅ Knowledge Hub articles inserted: ' + articleCount);

    await client.query('COMMIT');
    console.log('✅ Seeding completed successfully!');
    console.log('   Demo User:  demo@pawpal.com  / Password123!');
    console.log('   Admin User: admin@pawpal.com / Admin123!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();

