const { pool } = require('../config/db');

// GET /api/pets - Retrieve all pets owned by the authenticated user
async function getPets(req, res, next) {
  try {
    const userId = req.session.user.id;
    const query = `
      SELECT 
        p.*,
        COUNT(phr.id) AS health_records_count
      FROM pets p
      LEFT JOIN pet_health_records phr ON p.id = phr.pet_id
      WHERE p.owner_id = $1
      GROUP BY p.id
      ORDER BY p.created_at DESC;
    `;
    const result = await pool.query(query, [userId]);
    res.json({ pets: result.rows });
  } catch (err) {
    next(err);
  }
}

// POST /api/pets - Register a new pet profile
async function createPet(req, res, next) {
  try {
    const userId = req.session.user.id;
    const {
      name,
      animal_type,
      breed = '',
      date_of_birth,
      gender = '',
      image_url = '',
      additional_information = '',
    } = req.body;

    const dob = date_of_birth && date_of_birth.trim() !== '' ? date_of_birth : null;

    const query = `
      INSERT INTO pets 
        (owner_id, name, animal_type, breed, date_of_birth, gender, image_url, additional_information)
      VALUES 
        ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *;
    `;
    const values = [userId, name, animal_type, breed, dob, gender, image_url, additional_information];
    const result = await pool.query(query, values);

    res.status(201).json({
      message: 'Pet profile created successfully',
      pet: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/pets/:id - Retrieve pet details with strict ownership verification
async function getPetById(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.session.user;

    const query = `
      SELECT 
        p.*,
        u.name AS owner_name,
        u.email AS owner_email
      FROM pets p
      JOIN users u ON p.owner_id = u.id
      WHERE p.id = $1;
    `;
    const result = await pool.query(query, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pet profile not found' });
    }

    const pet = result.rows[0];

    // Strict ownership verification: owner or admin only
    if (pet.owner_id !== user.id && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Access forbidden. You do not own this pet profile.' });
    }

    res.json({ pet });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/pets/:id - Update owned pet profile
async function updatePet(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.session.user;

    // Check existing pet and ownership
    const checkRes = await pool.query('SELECT * FROM pets WHERE id = $1;', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Pet profile not found' });
    }

    const pet = checkRes.rows[0];
    if (pet.owner_id !== user.id && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Access forbidden. You do not own this pet profile.' });
    }

    const {
      name = pet.name,
      animal_type = pet.animal_type,
      breed = pet.breed,
      date_of_birth,
      gender = pet.gender,
      image_url = pet.image_url,
      additional_information = pet.additional_information,
    } = req.body;

    const dob = date_of_birth !== undefined
      ? (date_of_birth && date_of_birth.trim() !== '' ? date_of_birth : null)
      : pet.date_of_birth;

    const updateQuery = `
      UPDATE pets
      SET 
        name = $1,
        animal_type = $2,
        breed = $3,
        date_of_birth = $4,
        gender = $5,
        image_url = $6,
        additional_information = $7,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $8
      RETURNING *;
    `;
    const result = await pool.query(updateQuery, [
      name,
      animal_type,
      breed,
      dob,
      gender,
      image_url,
      additional_information,
      id,
    ]);

    res.json({
      message: 'Pet profile updated successfully',
      pet: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/pets/:id - Delete pet profile (cascades to health records)
async function deletePet(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.session.user;

    // Check existing pet and ownership
    const checkRes = await pool.query('SELECT * FROM pets WHERE id = $1;', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Pet profile not found' });
    }

    const pet = checkRes.rows[0];
    if (pet.owner_id !== user.id && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Access forbidden. You do not own this pet profile.' });
    }

    await pool.query('DELETE FROM pets WHERE id = $1;', [id]);

    res.json({ message: 'Pet profile deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getPets,
  createPet,
  getPetById,
  updatePet,
  deletePet,
};
