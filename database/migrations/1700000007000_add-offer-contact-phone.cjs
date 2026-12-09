/**
 * FR-10 / FR-11: a volunteer may OPTIONALLY share a contact number with an offer.
 * Only this value is shown to the reporter; profile email/phone are no longer exposed.
 * Existing offers stay NULL (no backfill from private profile data).
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE help_offers ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE help_offers DROP COLUMN IF EXISTS contact_phone;
  `);
};
