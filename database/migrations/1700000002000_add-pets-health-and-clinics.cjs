exports.up = (pgm) => {
  pgm.sql(`
    -- 1. Pets Table
    CREATE TABLE IF NOT EXISTS pets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      animal_type VARCHAR(100) NOT NULL,
      breed VARCHAR(255),
      date_of_birth DATE,
      gender VARCHAR(50),
      image_url TEXT,
      additional_information TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- 2. Pet Health Records Table (Vaccination, Medication, Deworming)
    CREATE TABLE IF NOT EXISTS pet_health_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      pet_id UUID NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      record_category VARCHAR(50) NOT NULL CHECK (record_category IN ('Vaccination', 'Medication', 'Deworming')),
      item_name VARCHAR(255) NOT NULL,
      administered_date DATE NOT NULL,
      next_due_date DATE,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- 3. Clinics Table (Veterinary directory in Dhaka)
    CREATE TABLE IF NOT EXISTS clinics (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(255) NOT NULL,
      address TEXT NOT NULL,
      area VARCHAR(100) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      opening_hours VARCHAR(255) NOT NULL,
      services TEXT NOT NULL,
      emergency_available BOOLEAN NOT NULL DEFAULT false,
      approximate_cost VARCHAR(100),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- 4. Indexes for query optimization and relational lookups
    CREATE INDEX IF NOT EXISTS idx_pets_owner_id ON pets(owner_id);
    CREATE INDEX IF NOT EXISTS idx_pet_health_records_pet_due ON pet_health_records(pet_id, next_due_date);
    CREATE INDEX IF NOT EXISTS idx_clinics_area_name ON clinics(area, name);
    CREATE INDEX IF NOT EXISTS idx_clinics_emergency ON clinics(emergency_available);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_clinics_emergency;
    DROP INDEX IF EXISTS idx_clinics_area_name;
    DROP INDEX IF EXISTS idx_pet_health_records_pet_due;
    DROP INDEX IF EXISTS idx_pets_owner_id;

    DROP TABLE IF EXISTS clinics;
    DROP TABLE IF EXISTS pet_health_records;
    DROP TABLE IF EXISTS pets;
  `);
};
