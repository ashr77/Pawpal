const express = require('express');
const router = express.Router();
const reminderController = require('../controllers/reminder.controller');
const { requireAuth } = require('../middleware/auth.middleware');

// GET /api/reminders - Automated health reminders for user's pets
router.get('/', requireAuth, reminderController.getReminders);

module.exports = router;
