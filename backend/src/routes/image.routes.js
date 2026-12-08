const express = require('express');
const router = express.Router();
const imageController = require('../controllers/image.controller');

// Public route; per-image permission checks happen in the controller.
router.get('/:owner/:file', imageController.getImage);

module.exports = router;
