const express = require('express');
const router = express.Router();
const petController = require('../controllers/pet.controller');
const healthRecordController = require('../controllers/healthRecord.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createPetSchema,
  updatePetSchema,
  createHealthRecordSchema,
  updateHealthRecordSchema,
} = require('../validators/pet.validator');

// 1. Pet Profile Management
router.get('/', requireAuth, petController.getPets);
router.post('/', requireAuth, validate(createPetSchema), petController.createPet);
router.get('/:id', requireAuth, petController.getPetById);
router.patch('/:id', requireAuth, validate(updatePetSchema), petController.updatePet);
router.delete('/:id', requireAuth, petController.deletePet);

// 2. Pet Health Records CRUD (Vaccination, Medication, Deworming)
router.get('/:id/health-records', requireAuth, healthRecordController.getHealthRecords);
router.post(
  '/:id/health-records',
  requireAuth,
  validate(createHealthRecordSchema),
  healthRecordController.createHealthRecord
);
router.patch(
  '/:id/health-records/:recordId',
  requireAuth,
  validate(updateHealthRecordSchema),
  healthRecordController.updateHealthRecord
);
router.delete(
  '/:id/health-records/:recordId',
  requireAuth,
  healthRecordController.deleteHealthRecord
);

module.exports = router;
