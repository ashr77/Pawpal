const express = require('express');
const { z } = require('zod');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const articleController = require('../controllers/article.controller');
const clinicController = require('../controllers/clinic.controller');
const { requireAdmin } = require('../middleware/auth.middleware');
const { coverUpload } = require('../middleware/upload.middleware');
const { validate } = require('../middleware/validate.middleware');
const { createArticleSchema, updateArticleSchema } = require('../validators/article.validator');
const { createClinicSchema, updateClinicSchema } = require('../validators/clinic.validator');

const verificationSchema = z.object({
  verification_status: z.enum(['Verified', 'Unverified'], {
    errorMap: () => ({ message: "verification_status must be 'Verified' or 'Unverified'" }),
  }),
});

// Every /api/admin route is administrator-only (401 when logged out, 403 for ordinary users).
router.use(requireAdmin);

// Administrative summary
router.get('/dashboard', adminController.getDashboard);

// Rescue reports: verification (outline 2.7) and moderation (FR-18)
router.get('/reports', adminController.listReports);
router.patch('/reports/:id/verification', validate(verificationSchema), adminController.setVerification);
router.patch('/reports/:id/hide', adminController.hideReport);
router.patch('/reports/:id/restore', adminController.restoreReport);

// Veterinary clinic management (FR-19)
router.post('/clinics', validate(createClinicSchema), clinicController.createClinic);
router.patch('/clinics/:id', validate(updateClinicSchema), clinicController.updateClinic);
router.delete('/clinics/:id', clinicController.deleteClinic);

// Knowledge Hub article management (FR-20)
router.get('/articles', articleController.adminList);
router.post('/articles', validate(createArticleSchema), articleController.adminCreate);
router.get('/articles/:id', articleController.adminGet);
router.patch('/articles/:id', validate(updateArticleSchema), articleController.adminUpdate);
router.patch('/articles/:id/publish', articleController.adminPublish);
router.patch('/articles/:id/unpublish', articleController.adminUnpublish);
router.delete('/articles/:id', articleController.adminDelete);
// Cover images: validated by content and dimensions, optimised to WebP, stored in the private bucket
router.put('/articles/:id/cover-image', coverUpload, articleController.adminSetCover);
router.delete('/articles/:id/cover-image', articleController.adminRemoveCover);

module.exports = router;
