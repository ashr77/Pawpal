/**
 * FR-18 / FR-05: administrator moderation of rescue reports.
 *
 * Visibility is stored separately from the rescue case status (Active / In Progress /
 * Resolved). Hiding never deletes the report or its timeline / offers.
 * Additive only: existing rows get is_hidden = false.
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE rescue_reports
      ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS hidden_by UUID REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS hidden_reason TEXT;

    CREATE INDEX IF NOT EXISTS idx_rescue_reports_visible
      ON rescue_reports (urgency, created_at DESC) WHERE is_hidden = false;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_rescue_reports_visible;
    ALTER TABLE rescue_reports
      DROP COLUMN IF EXISTS hidden_reason,
      DROP COLUMN IF EXISTS hidden_by,
      DROP COLUMN IF EXISTS hidden_at,
      DROP COLUMN IF EXISTS is_hidden;
  `);
};
