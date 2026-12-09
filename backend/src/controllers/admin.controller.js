const db = require('../config/db');

/**
 * FR-18: rescue report moderation (administrators only; routes use requireAdmin).
 * Hiding changes visibility only. The report, its rescue status, timeline and offers
 * are preserved, and restoring makes it public again.
 */

// GET /api/admin/reports?visibility=all|visible|hidden&search=
async function listReports(req, res, next) {
  try {
    const { visibility = 'all', search } = req.query;
    const conditions = [];
    const params = [];

    if (visibility === 'hidden') conditions.push('r.is_hidden = true');
    else if (visibility === 'visible') conditions.push('r.is_hidden = false');

    if (search && String(search).trim() !== '') {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`(r.location ILIKE $${params.length} OR r.description ILIKE $${params.length} OR r.animal_type ILIKE $${params.length} OR u.name ILIKE $${params.length})`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT r.id, r.reporter_id, u.name AS reporter_name, r.report_type, r.animal_type, r.location,
              r.description, r.urgency, r.status, r.image_url, r.created_at, r.updated_at,
              r.verification_status, r.contact_information,
              r.is_hidden, r.hidden_at, r.hidden_reason, hb.name AS hidden_by_name,
              (SELECT COUNT(*)::int FROM help_offers h WHERE h.report_id = r.id) AS offers_count
         FROM rescue_reports r
         JOIN users u ON u.id = r.reporter_id
         LEFT JOIN users hb ON hb.id = r.hidden_by
         ${where}
        ORDER BY r.is_hidden DESC, r.created_at DESC;`,
      params
    );

    const counts = await db.query(
      `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_hidden)::int AS hidden FROM rescue_reports;`
    );
    return res.json({ reports: result.rows, counts: counts.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function setVisibility(req, res, next, hide) {
  try {
    const { id } = req.params;
    const reason = hide && typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : null;

    const result = await db.query(
      hide
        ? `UPDATE rescue_reports
              SET is_hidden = true, hidden_at = CURRENT_TIMESTAMP, hidden_by = $2, hidden_reason = $3
            WHERE id = $1
        RETURNING id, status, is_hidden, hidden_at, hidden_reason;`
        : `UPDATE rescue_reports
              SET is_hidden = false, hidden_at = NULL, hidden_by = NULL, hidden_reason = NULL
            WHERE id = $1
        RETURNING id, status, is_hidden, hidden_at, hidden_reason;`,
      hide ? [id, req.session.user.id, reason || null] : [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Rescue report not found.' });
    }
    return res.json({
      message: hide ? 'Report hidden from public view.' : 'Report restored to public view.',
      report: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

// PATCH /api/admin/reports/:id/hide   body: { reason?: string }
const hideReport = (req, res, next) => setVisibility(req, res, next, true);
// PATCH /api/admin/reports/:id/restore
const restoreReport = (req, res, next) => setVisibility(req, res, next, false);

/**
 * PATCH /api/admin/reports/:id/verification   body: { verification_status: 'Verified' | 'Unverified' }
 * Outline feature 2.7: the badge shows an administrator reviewed the report. It does not
 * guarantee every claim is accurate. Independent of case status and visibility.
 */
async function setVerification(req, res, next) {
  try {
    const { verification_status: value } = req.body;
    const result = await db.query(
      `UPDATE rescue_reports SET verification_status = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING id, status, is_hidden, verification_status;`,
      [value, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Rescue report not found.' });
    return res.json({ message: `Report marked ${value}.`, report: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

/** GET /api/admin/dashboard: operational summary for the administrator dashboard. */
async function getDashboard(req, res, next) {
  try {
    const { rows } = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM rescue_reports)::int                                  AS reports_total,
        (SELECT COUNT(*) FROM rescue_reports WHERE status = 'Active')::int          AS reports_active,
        (SELECT COUNT(*) FROM rescue_reports WHERE status = 'In Progress')::int     AS reports_in_progress,
        (SELECT COUNT(*) FROM rescue_reports WHERE status = 'Resolved')::int        AS reports_resolved,
        (SELECT COUNT(*) FROM rescue_reports WHERE urgency = 'Critical' AND status <> 'Resolved')::int AS reports_open_critical,
        (SELECT COUNT(*) FROM rescue_reports WHERE verification_status = 'Verified')::int AS reports_verified,
        (SELECT COUNT(*) FROM rescue_reports WHERE verification_status = 'Unverified' AND is_hidden = false)::int AS reports_awaiting_review,
        (SELECT COUNT(*) FROM rescue_reports WHERE is_hidden)::int                  AS reports_hidden,
        (SELECT COUNT(*) FROM help_offers)::int                                     AS offers_total,
        (SELECT COUNT(*) FROM users)::int                                           AS users_total,
        (SELECT COUNT(*) FROM users WHERE role = 'ADMIN')::int                      AS admins_total,
        (SELECT COUNT(*) FROM clinics)::int                                         AS clinics_total,
        (SELECT COUNT(*) FROM articles WHERE status = 'PUBLISHED')::int             AS articles_published,
        (SELECT COUNT(*) FROM articles WHERE status = 'DRAFT')::int                 AS articles_draft,
        (SELECT COUNT(*) FROM pets)::int                                            AS pets_total;
    `);
    const recent = await db.query(
      `SELECT r.id, r.animal_type, r.report_type, r.location, r.urgency, r.status, r.verification_status,
              r.is_hidden, r.created_at, u.name AS reporter_name
         FROM rescue_reports r JOIN users u ON u.id = r.reporter_id
        ORDER BY r.created_at DESC LIMIT 5;`
    );
    return res.json({ summary: rows[0], recentReports: recent.rows });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listReports, hideReport, restoreReport, setVerification, getDashboard };
