const { pool } = require('../config/db');

// Helper to verify pet exists and is owned by authenticated user (or admin)
async function verifyPetOwnership(petId, user) {
  const res = await pool.query('SELECT * FROM pets WHERE id = $1;', [petId]);
  if (res.rows.length === 0) {
    return { errorStatus: 404, message: 'Pet profile not found' };
  }
  const pet = res.rows[0];
  if (pet.owner_id !== user.id && user.role !== 'ADMIN') {
    return { errorStatus: 403, message: 'Access forbidden. You do not own this pet profile.' };
  }
  return { pet };
}

// GET /api/pets/:id/health-records - Retrieve medical history for a pet
async function getHealthRecords(req, res, next) {
  try {
    const { id: petId } = req.params;
    const user = req.session.user;

    const authCheck = await verifyPetOwnership(petId, user);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ error: authCheck.message });
    }

    const query = `
      SELECT * FROM pet_health_records
      WHERE pet_id = $1
      ORDER BY administered_date DESC, created_at DESC;
    `;
    const result = await pool.query(query, [petId]);

    res.json({ records: result.rows });
  } catch (err) {
    next(err);
  }
}

// POST /api/pets/:id/health-records - Add a new health record entry
async function createHealthRecord(req, res, next) {
  try {
    const { id: petId } = req.params;
    const user = req.session.user;

    const authCheck = await verifyPetOwnership(petId, user);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ error: authCheck.message });
    }

    const {
      record_category,
      item_name,
      administered_date,
      next_due_date,
      notes = '',
    } = req.body;

    // Validator already normalised '' to null and checked real calendar dates.
    const dueDate = next_due_date || null;

    const query = `
      INSERT INTO pet_health_records
        (pet_id, record_category, item_name, administered_date, next_due_date, notes)
      VALUES 
        ($1, $2, $3, $4, $5, $6)
      RETURNING *;
    `;
    const values = [petId, record_category, item_name, administered_date, dueDate, notes];
    const result = await pool.query(query, values);

    res.status(201).json({
      message: 'Health record added successfully',
      record: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/pets/:id/health-records/:recordId - Edit an existing health record
async function updateHealthRecord(req, res, next) {
  try {
    const { id: petId, recordId } = req.params;
    const user = req.session.user;

    const authCheck = await verifyPetOwnership(petId, user);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ error: authCheck.message });
    }

    // Verify record exists and belongs to this pet
    const recordRes = await pool.query(
      'SELECT * FROM pet_health_records WHERE id = $1 AND pet_id = $2;',
      [recordId, petId]
    );
    if (recordRes.rows.length === 0) {
      return res.status(404).json({ error: 'Health record not found' });
    }

    const existing = recordRes.rows[0];
    const {
      record_category = existing.record_category,
      item_name = existing.item_name,
      administered_date = existing.administered_date,
      next_due_date,
      notes = existing.notes,
    } = req.body;

    // undefined = keep the stored value; null = cleared (validator normalised '' to null).
    const dueDate = next_due_date !== undefined ? next_due_date : existing.next_due_date;

    if (dueDate && dueDate < administered_date) {
      return res.status(400).json({
        error: 'Validation failed',
        details: [{ field: 'next_due_date', message: 'Next due date cannot be earlier than the date given' }],
      });
    }

    const updateQuery = `
      UPDATE pet_health_records
      SET 
        record_category = $1,
        item_name = $2,
        administered_date = $3,
        next_due_date = $4,
        notes = $5
      WHERE id = $6 AND pet_id = $7
      RETURNING *;
    `;
    const result = await pool.query(updateQuery, [
      record_category,
      item_name,
      administered_date,
      dueDate,
      notes,
      recordId,
      petId,
    ]);

    res.json({
      message: 'Health record updated successfully',
      record: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/pets/:id/health-records/:recordId - Remove a health record
async function deleteHealthRecord(req, res, next) {
  try {
    const { id: petId, recordId } = req.params;
    const user = req.session.user;

    const authCheck = await verifyPetOwnership(petId, user);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ error: authCheck.message });
    }

    const recordRes = await pool.query(
      'SELECT * FROM pet_health_records WHERE id = $1 AND pet_id = $2;',
      [recordId, petId]
    );
    if (recordRes.rows.length === 0) {
      return res.status(404).json({ error: 'Health record not found' });
    }

    await pool.query('DELETE FROM pet_health_records WHERE id = $1 AND pet_id = $2;', [
      recordId,
      petId,
    ]);

    res.json({ message: 'Health record deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getHealthRecords,
  createHealthRecord,
  updateHealthRecord,
  deleteHealthRecord,
};
