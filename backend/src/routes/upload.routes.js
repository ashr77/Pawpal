const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload.middleware');
const { requireAuth } = require('../middleware/auth.middleware');
const storageService = require('../services/storage.service');

router.post('/', requireAuth, (req, res, next) => {
  upload.single('image')(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File size exceeds maximum allowed limit of 5MB.' });
      }
      return res.status(400).json({ error: err.message || 'Error uploading file.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file to upload.' });
    }

    try {
      // Response shape unchanged: { message, imageUrl, filename }
      const { imageUrl, filename } = await storageService.saveImage(req.file, { userId: req.session.user.id });
      return res.status(201).json({
        message: 'Image uploaded successfully',
        imageUrl,
        filename,
      });
    } catch (storeErr) {
      if (storeErr.status === 400) {
        // Content is not a real JPEG/PNG/WEBP/GIF (same message as the type filter)
        return res.status(400).json({ error: storeErr.message });
      }
      return next(storeErr);
    }
  });
});

module.exports = router;
