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

/**
 * Care Guide cover uploads (admin only): JPG / PNG / WebP up to 8 MB. The browser's MIME type
 * is only a first filter; the real format and dimensions are checked again from the file
 * content in guideImage.service.js before anything is stored.
 */
const coverMulter = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(Object.assign(new Error('Unsupported file. Please upload a JPG, PNG or WebP image.'), { status: 400 }));
  },
});

function coverUpload(req, res, next) {
  coverMulter.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'The image is too large. The maximum size is 8 MB.' });
    return res.status(400).json({ error: err.status === 400 ? err.message : 'The upload could not be read. Please try again.' });
  });
}

module.exports = upload;
module.exports.coverUpload = coverUpload;
