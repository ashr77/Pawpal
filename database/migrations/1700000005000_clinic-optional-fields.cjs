/**
 * FR-13 / FR-19: opening hours are optional ("shown if recorded"), and admin edits
 * need an updated_at timestamp. Additive only: existing values are kept.
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE clinics ALTER COLUMN opening_hours DROP NOT NULL;
    ALTER TABLE clinics
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE clinics DROP COLUMN IF EXISTS updated_at;
    UPDATE clinics SET opening_hours = 'Not recorded' WHERE opening_hours IS NULL;
    ALTER TABLE clinics ALTER COLUMN opening_hours SET NOT NULL;
  `);
};
