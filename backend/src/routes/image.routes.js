const express = require('express');
const router = express.Router();
const imageController = require('../controllers/image.controller');

// Public routes; per-image permission checks happen in the controller.
router.get('/care-guides/:folder/:file', imageController.getGuideImage);
router.get('/:owner/:file', imageController.getImage);

module.exports = router;
