/**
 * Image storage with two drivers, selected by STORAGE_DRIVER (read on every call):
 *
 *   local    (default) -> file written to backend/uploads, URL "/uploads/<file>"   (original behaviour)
 *   supabase           -> object in the PRIVATE Supabase bucket, URL "/api/images/<owner>/<file>"
 *
 * Supabase object keys are "<owner>/<file>":
 *   <owner> = uploader's user UUID, or "legacy" for old local files that no record referenced
 *   <file>  = img-<timestamp>-<12 hex>.<ext>   (same naming scheme as local uploads)
 *
 * Images are never served from a public bucket: GET /api/images/... checks permissions and
 * redirects to a short-lived signed URL (see image.controller.js).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getSupabaseAdmin } = require('../config/supabase');

// UPLOADS_DIR lets tests use a temporary folder; default is backend/uploads (unchanged).
const UPLOAD_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(__dirname, '../../uploads');
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB, same as the upload middleware
const SIGNED_URL_TTL_SECONDS = 300;
const EXT_TO_MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const OWNER_RE = new RegExp(`^(${UUID_RE}|legacy)$`, 'i');
const FILE_RE = /^img-\d{10,16}-[0-9a-f]{12}\.(jpe?g|png|webp|gif)$/i;
const IMAGE_URL_PREFIX = '/api/images/';

function getDriver() {
  const driver = String(process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
  if (driver !== 'local' && driver !== 'supabase') {
    throw new Error(`Unknown STORAGE_DRIVER "${driver}" (expected "local" or "supabase").`);
  }
  return driver;
}

function getBucket() {
  return process.env.SUPABASE_STORAGE_BUCKET || 'pawpal-images';
}

/**
 * Identify the real image format from the file's first bytes ("magic numbers").
 * The browser-supplied file name and MIME type are NOT trusted.
 * Returns { mime, ext } for JPEG / PNG / GIF / WEBP, otherwise null.
 */
function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: '.png' };
  const head6 = buffer.subarray(0, 6).toString('latin1');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return { mime: 'image/gif', ext: '.gif' };
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

function generateFilename(ext) {
  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  return `img-${uniqueSuffix}${ext}`;
}

function invalidImageError() {
  const err = new Error('Only JPEG, PNG, WEBP, and GIF images are allowed.');
  err.status = 400;
  return err;
}

function isValidOwner(owner) {
  return OWNER_RE.test(String(owner || ''));
}

function isValidFilename(file) {
  return FILE_RE.test(String(file || ''));
}

function imageUrlForKey(key) {
  return `${IMAGE_URL_PREFIX}${key}`;
}

function mimeForFilename(file) {
  return EXT_TO_MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

/**
 * Store an uploaded image. `file` is a multer memory-storage file object.
 * Returns the same shape as the original endpoint: { imageUrl, filename }.
 */
async function saveImage(file, { userId }) {
  // Validate the actual content; the extension and content type come from the detected format.
  const detected = detectImageType(file.buffer);
  if (!detected) throw invalidImageError();
  const filename = generateFilename(detected.ext);

  if (getDriver() === 'local') {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    await fs.promises.writeFile(path.join(UPLOAD_DIR, filename), file.buffer, { flag: 'wx' });
    return { imageUrl: `/uploads/${filename}`, filename };
  }

  if (!isValidOwner(userId)) {
    throw new Error('Cannot store image: invalid uploader id.');
  }
  const key = `${userId}/${filename}`;
  const { error } = await getSupabaseAdmin()
    .storage.from(getBucket())
    .upload(key, file.buffer, { contentType: detected.mime, upsert: false, cacheControl: '3600' });
  if (error) {
    const err = new Error('Could not store the image. Please try again.');
    err.status = 502;
    err.cause = error;
    throw err;
  }
  return { imageUrl: imageUrlForKey(key), filename };
}

/** Create a short-lived signed URL for a private object. Returns null if the object does not exist. */
async function createSignedImageUrl(key, expiresIn = SIGNED_URL_TTL_SECONDS) {
  const { data, error } = await getSupabaseAdmin().storage.from(getBucket()).createSignedUrl(key, expiresIn);
  if (error || !data || !data.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Create the private bucket if missing, or tighten an existing one.
 * Never deletes or empties a bucket. Refuses to continue if the bucket is public.
 */
async function ensurePrivateBucket() {
  const storage = getSupabaseAdmin().storage;
  const bucket = getBucket();
  const settings = { public: false, fileSizeLimit: MAX_FILE_SIZE, allowedMimeTypes: ALLOWED_MIME_TYPES };

  const { data: existing } = await storage.getBucket(bucket);
  if (!existing) {
    const { error } = await storage.createBucket(bucket, settings);
    if (error) throw new Error(`Could not create bucket "${bucket}": ${error.message}`);
    return { bucket, created: true };
  }
  if (existing.public) {
    throw new Error(`Bucket "${bucket}" is PUBLIC. Refusing to use it; make it private in the dashboard first.`);
  }
  const { error } = await storage.updateBucket(bucket, settings);
  if (error) throw new Error(`Could not update bucket "${bucket}" settings: ${error.message}`);
  return { bucket, created: false };
}

module.exports = {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
  SIGNED_URL_TTL_SECONDS,
  IMAGE_URL_PREFIX,
  UPLOAD_DIR,
  getDriver,
  getBucket,
  isValidOwner,
  isValidFilename,
  imageUrlForKey,
  mimeForFilename,
  detectImageType,
  saveImage,
  createSignedImageUrl,
  ensurePrivateBucket,
};
