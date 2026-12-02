const express = require('express');
const router = express.Router();
const clinicController = require('../controllers/clinic.controller');

// Public veterinary clinic discovery
router.get('/', clinicController.getClinics);
router.get('/:id', clinicController.getClinicById);

module.exports = router;
