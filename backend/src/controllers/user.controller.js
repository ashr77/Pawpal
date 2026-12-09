const db = require('../config/db');
const authService = require('../services/auth.service');

async function getProfile(req, res, next) {
  try {
    const result = await db.query(
      'SELECT id, name, email, phone, area, role, created_at, updated_at FROM users WHERE id = $1;',
      [req.session.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ profile: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name, phone, area } = req.body;
    const userId = req.session.user.id;

    const result = await db.query(
      `UPDATE users 
       SET 
         name = COALESCE($1, name),
         phone = COALESCE($2, phone),
         area = COALESCE($3, area),
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING id, name, email, phone, area, role, updated_at;`,
      [name, phone, area, userId]
    );

    const updated = result.rows[0];
    req.session.user = {
      ...req.session.user,
      name: updated.name,
      phone: updated.phone,
      area: updated.area,
    };

    return res.json({
      message: 'Profile updated successfully',
      user: req.session.user,
    });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.session.user.id;

    // local: bcrypt (original); supabase: Supabase Auth + PawPal hash updated together
    const outcome = await authService.changePassword(userId, currentPassword, newPassword);

    if (outcome === 'not_found') {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (outcome === 'invalid_current') {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    if (err instanceof authService.AuthServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  }
}

/**
 * Retrieve user's own submitted rescue reports (GET /api/users/me/reports)
 */
async function getMyReports(req, res, next) {
  try {
    const userId = req.session.user.id;
    const query = `
      SELECT 
        r.id,
        r.reporter_id,
        r.report_type,
        r.animal_type,
        r.image_url,
        r.location,
        r.description,
        r.animal_condition,
        r.contact_information,
        r.urgency,
        r.status,
        r.verification_status,
        r.is_hidden,
        r.created_at,
        r.updated_at,
        (SELECT COUNT(*)::int FROM help_offers h WHERE h.report_id = r.id) AS offers_count,
        (SELECT COUNT(*)::int FROM rescue_updates u WHERE u.report_id = r.id) AS updates_count
      FROM rescue_reports r
      WHERE r.reporter_id = $1
      ORDER BY r.created_at DESC;
    `;
    const result = await db.query(query, [userId]);
    return res.json({ reports: result.rows });
  } catch (err) {
    next(err);
  }
}

/**
 * Retrieve user's own volunteering activity (GET /api/users/me/offers)
 */
async function getMyOffers(req, res, next) {
  try {
    const userId = req.session.user.id;
    const query = `
      SELECT 
        h.id,
        h.report_id,
        h.volunteer_id,
        h.help_type,
        h.message,
        h.contact_phone,
        h.status AS offer_status,
        h.created_at,
        r.is_hidden AS report_hidden,
        -- Details of a moderator-hidden report are not shown to volunteers.
        CASE WHEN r.is_hidden THEN NULL ELSE r.animal_type END AS animal_type,
        CASE WHEN r.is_hidden THEN NULL ELSE r.report_type END AS report_type,
        CASE WHEN r.is_hidden THEN NULL ELSE r.location END AS location,
        CASE WHEN r.is_hidden THEN NULL ELSE r.urgency END AS urgency,
        CASE WHEN r.is_hidden THEN NULL ELSE r.status END AS report_status,
        CASE WHEN r.is_hidden THEN NULL ELSE r.image_url END AS image_url,
        CASE WHEN r.is_hidden THEN NULL ELSE u.name END AS reporter_name,
        -- The coordination contact the reporter published on the report,
        -- never the reporter's private profile phone.
        CASE WHEN r.is_hidden THEN NULL ELSE r.contact_information END AS reporter_contact
      FROM help_offers h
      JOIN rescue_reports r ON h.report_id = r.id
      JOIN users u ON r.reporter_id = u.id
      WHERE h.volunteer_id = $1
      ORDER BY h.created_at DESC;
    `;
    const result = await db.query(query, [userId]);
    return res.json({ offers: result.rows });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  getMyReports,
  getMyOffers,
};
