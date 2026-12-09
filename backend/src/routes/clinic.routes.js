const express = require('express');
const router = express.Router();
const clinicController = require('../controllers/clinic.controller');

// Public veterinary clinic discovery (FR-12 / FR-13).
// Administrator create / update / delete live under /api/admin/clinics (admin.routes.js).
router.get('/', clinicController.getClinics);
router.get('/:id', clinicController.getClinicById);

module.exports = router;
