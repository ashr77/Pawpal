const multer = require('multer');
const { ALLOWED_MIME_TYPES, MAX_FILE_SIZE } = require('../services/storage.service');

// Files are kept in memory; storage.service.js then writes them to backend/uploads
// (STORAGE_DRIVER=local, the default) or to the private Supabase bucket.
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only JPEG, PNG, WEBP, and GIF images are allowed.'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE, // 5MB limit
  },
});

module.exports = upload;
