const { pool } = require('../config/db');

// GET /api/clinics - Publicly browse, search and filter veterinary clinics
async function getClinics(req, res, next) {
  try {
    const { search, area, emergency } = req.query;

    const conditions = [];
    const values = [];

    if (typeof search === 'string' && search.trim() !== '') {
      values.push(`%${search.trim()}%`);
      const idx = values.length;
      conditions.push(`(name ILIKE $${idx} OR services ILIKE $${idx} OR address ILIKE $${idx} OR area ILIKE $${idx})`);
    }

    if (typeof area === 'string' && area.trim() !== '') {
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

// ---- FR-19: administrator clinic management (routes use requireAdmin) ----

const COLUMNS = ['name', 'address', 'area', 'phone', 'services', 'opening_hours', 'approximate_cost', 'emergency_available'];

// POST /api/clinics
async function createClinic(req, res, next) {
  try {
    const b = req.body;
    const result = await pool.query(
      `INSERT INTO clinics (name, address, area, phone, services, opening_hours, approximate_cost, emergency_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *;`,
      [b.name, b.address, b.area, b.phone, b.services, b.opening_hours ?? null, b.approximate_cost ?? null, b.emergency_available ?? false]
    );
    res.status(201).json({ message: 'Clinic added to the directory.', clinic: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/clinics/:id  (only the fields sent are changed)
async function updateClinic(req, res, next) {
  try {
    const sets = [];
    const values = [];
    for (const col of COLUMNS) {
      if (req.body[col] !== undefined) {
        values.push(req.body[col]);
        sets.push(`${col} = $${values.length}`);
      }
    }
    values.push(req.params.id);
    const result = await pool.query(
      `UPDATE clinics SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = $${values.length}
        RETURNING *;`,
      values
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Veterinary clinic not found' });
    }
    res.json({ message: 'Clinic details updated.', clinic: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/clinics/:id
async function deleteClinic(req, res, next) {
  try {
    const result = await pool.query('DELETE FROM clinics WHERE id = $1 RETURNING id, name;', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Veterinary clinic not found' });
    }
    res.json({ message: `"${result.rows[0].name}" was removed from the directory.`, id: result.rows[0].id });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getClinics,
  getClinicById,
  createClinic,
  updateClinic,
  deleteClinic,
};
