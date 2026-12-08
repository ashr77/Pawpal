const { pool } = require('../config/db');

// GET /api/reminders - Automated Health Reminders Engine for user's owned pets
async function getReminders(req, res, next) {
  try {
    const userId = req.session.user.id;

    const query = `
      SELECT 
        phr.id,
        phr.pet_id,
        phr.record_category,
        phr.item_name,
        TO_CHAR(phr.administered_date, 'YYYY-MM-DD') AS administered_date,
        TO_CHAR(phr.next_due_date, 'YYYY-MM-DD') AS next_due_date,
        phr.notes,
        phr.created_at,
        p.name AS pet_name,
        p.animal_type,
        p.breed AS pet_breed,
        p.image_url AS pet_image_url,
        CAST((phr.next_due_date - CURRENT_DATE) AS INTEGER) AS days_until_due,
        CASE 
          WHEN phr.next_due_date < CURRENT_DATE THEN 'Overdue'
          WHEN phr.next_due_date = CURRENT_DATE THEN 'Due Today'
          WHEN phr.next_due_date <= (CURRENT_DATE + 7) THEN 'Upcoming'
          ELSE 'Future'
        END AS reminder_status
      FROM pet_health_records phr
      JOIN pets p ON phr.pet_id = p.id
      WHERE p.owner_id = $1 AND phr.next_due_date IS NOT NULL
      ORDER BY phr.next_due_date ASC;
    `;

    const result = await pool.query(query, [userId]);
    const allRecords = result.rows.map(r => ({
      ...r,
      days_until_due: parseInt(r.days_until_due, 10),
    }));

    const overdue = allRecords.filter(r => r.reminder_status === 'Overdue');
    const dueToday = allRecords.filter(r => r.reminder_status === 'Due Today');
    const upcoming = allRecords.filter(r => r.reminder_status === 'Upcoming');
    const activeReminders = allRecords.filter(r => r.reminder_status !== 'Future');

    res.json({
      reminders: activeReminders,
      allReminders: allRecords,
      overdue,
      dueToday,
      upcoming,
      summary: {
        overdueCount: overdue.length,
        dueTodayCount: dueToday.length,
        upcomingCount: upcoming.length,
        totalActive: activeReminders.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getReminders,
};
