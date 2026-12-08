const { pool } = require('../config/db');

// GET /api/clinics - Publicly browse, search and filter veterinary clinics
async function getClinics(req, res, next) {
  try {
    const { search, area, emergency } = req.query;

    const conditions = [];
    const values = [];

    if (search && search.trim() !== '') {
      values.push(`%${search.trim()}%`);
      const idx = values.length;
      conditions.push(`(name ILIKE $${idx} OR services ILIKE $${idx} OR address ILIKE $${idx} OR area ILIKE $${idx})`);
    }

    if (area && area.trim() !== '') {
      values.push(`%${area.trim()}%`);
      conditions.push(`area ILIKE $${values.length}`);
    }

    if (emergency !== undefined && emergency !== '') {
      const isEmergency = emergency === true || emergency === 'true';
      if (isEmergency) {
        conditions.push('emergency_available = true');
      }
    }

    let query = 'SELECT * FROM clinics';
    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }
    query += ' ORDER BY emergency_available DESC, name ASC;';

    const result = await pool.query(query, values);
    res.json({ clinics: result.rows });
  } catch (err) {
    next(err);
  }
}

// GET /api/clinics/:id - Retrieve single clinic details and service list
async function getClinicById(req, res, next) {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM clinics WHERE id = $1;', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Veterinary clinic not found' });
    }

    res.json({ clinic: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getClinics,
  getClinicById,
};
