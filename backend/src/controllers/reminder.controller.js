const { pool } = require('../config/db');
const { todayInBusinessZone, classifyDueDate, BUSINESS_TIME_ZONE } = require('../utils/dates');

// GET /api/reminders - Automated Health Reminders Engine for user's owned pets (FR-16)
//
// "Today" is the calendar date in Asia/Dhaka, computed in Node and used for every
// comparison. The database server's own CURRENT_DATE (UTC on Supabase) is never used,
// so a reminder cannot flip category between 00:00 and 06:00 Dhaka time.
async function getReminders(req, res, next) {
  try {
    const userId = req.session.user.id;
    const today = todayInBusinessZone();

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
        p.image_url AS pet_image_url
      FROM pet_health_records phr
      JOIN pets p ON phr.pet_id = p.id
      WHERE p.owner_id = $1 AND phr.next_due_date IS NOT NULL
      ORDER BY phr.next_due_date ASC, phr.created_at ASC;
    `;

    const result = await pool.query(query, [userId]);
    const allRecords = result.rows.map((r) => {
      const { status, days } = classifyDueDate(r.next_due_date, today);
      return { ...r, days_until_due: days, reminder_status: status };
    });

    const overdue = allRecords.filter((r) => r.reminder_status === 'Overdue');
    const dueToday = allRecords.filter((r) => r.reminder_status === 'Due Today');
    const upcoming = allRecords.filter((r) => r.reminder_status === 'Upcoming');
    const activeReminders = allRecords.filter((r) => r.reminder_status !== 'Future');

    res.json({
      today,
      timeZone: BUSINESS_TIME_ZONE,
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
