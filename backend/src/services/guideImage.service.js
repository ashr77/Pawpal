/**
 * Care Guide (Knowledge Hub) images.
 *
 * Reuses the existing storage architecture (storage.service.js):
 *   - same STORAGE_DRIVER switch (local | supabase) and the same PRIVATE bucket,
 *   - same content sniffing (magic numbers; file names and browser MIME types are not trusted),
 *   - same serving model: GET /api/images/... checks visibility, then redirects to a short-lived
 *     signed URL (supabase) or streams the file (local).
 *
 * Objects live in their own namespace inside the bucket, so they can never collide with or
 * touch report/pet images ("<uuid>/img-..." keys):
 *
 *   care-guides/articles/guide-<timestamp>-<12 hex>.webp   admin uploads
 *   care-guides/articles/guide-<24 hex>.webp               imports (name = hash of the source photo)
 *   care-guides/branding/guide-...webp                     page-level images (Knowledge Hub hero)
 *
 * Every stored image is re-encoded here: EXIF-rotated, metadata stripped, scaled down to at
 * most 1200 px wide (never cropped, never enlarged) and saved as WebP.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const db = require('../config/db');
const { getSupabaseAdmin } = require('../config/supabase');
const storage = require('./storage.service');

const FOLDERS = ['articles', 'branding'];
const ACCEPTED_INPUT = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_INPUT_BYTES = 8 * 1024 * 1024; // originals are re-encoded, so allow larger phone photos
const MIN_WIDTH = 600;
const MIN_HEIGHT = 300;
const MAX_SIDE = 12000;
const MAX_INPUT_PIXELS = 60_000_000; // decompression-bomb guard
const OUTPUT = { maxWidth: 1200, maxHeight: 1200, quality: 80 };
const PATH_RE = /^care-guides\/(articles|branding)\/guide-(\d{10,16}-[0-9a-f]{12}|[0-9a-f]{24})\.webp$/;

// Local driver: kept OUTSIDE the public /uploads folder, so unpublished images are only
// reachable through the visibility-checked /api/images route.
function localRoot() {
  return process.env.GUIDE_STORAGE_DIR ? path.resolve(process.env.GUIDE_STORAGE_DIR) : path.join(__dirname, '../../storage');
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function isValidGuidePath(p) {
  return PATH_RE.test(String(p || ''));
}

function urlForPath(p) {
  return p ? `${storage.IMAGE_URL_PREFIX}${p}` : null;
}

/** New collision-resistant object path. With `sourceHash`, the name is derived from it (idempotent imports). */
function newObjectPath(folder, sourceHash) {
  if (!FOLDERS.includes(folder)) throw new Error(`Unknown guide image folder "${folder}"`);
  const name = sourceHash
    ? `guide-${String(sourceHash).toLowerCase().slice(0, 24)}.webp`
    : `guide-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.webp`;
  const p = `care-guides/${folder}/${name}`;
  if (!isValidGuidePath(p)) throw new Error('Invalid guide image name');
  return p;
}

/**
 * Validate an uploaded image by its real content and dimensions, then optimise it.
 * Returns { buffer, width, height, bytes } of the WebP output.
 */
async function processGuideImage(input) {
  if (!Buffer.isBuffer(input) || input.length === 0) throw httpError(400, 'Please choose an image file.');
  if (input.length > MAX_INPUT_BYTES) throw httpError(400, 'The image is too large. The maximum size is 8 MB.');
  const detected = storage.detectImageType(input);
  if (!detected || !ACCEPTED_INPUT.includes(detected.mime)) {
    throw httpError(400, 'Unsupported file. Please upload a JPG, PNG or WebP image.');
  }

  let meta;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw httpError(400, 'The image file is damaged or could not be read.');
  }
  // EXIF orientations 5-8 swap width and height.
  const swap = meta.orientation >= 5;
  const width = swap ? meta.height : meta.width;
  const height = swap ? meta.width : meta.height;
  if (!width || !height) throw httpError(400, 'The image file is damaged or could not be read.');
  if (width > MAX_SIDE || height > MAX_SIDE) throw httpError(400, `The image is too large (maximum ${MAX_SIDE} px per side).`);
  if (width < MIN_WIDTH || height < MIN_HEIGHT) {
    throw httpError(400, `The image is too small (${width} × ${height} px). Use at least ${MIN_WIDTH} × ${MIN_HEIGHT} px; 1200 × 675 px is recommended.`);
  }

  try {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: OUTPUT.maxWidth, height: OUTPUT.maxHeight, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: OUTPUT.quality, effort: 5 })
      .toBuffer({ resolveWithObject: true });
    return { buffer: data, width: info.width, height: info.height, bytes: data.length };
  } catch {
    throw httpError(400, 'The image file is damaged or could not be read.');
  }
}

/**
 * Store an optimised image at `objectPath`. Never overwrites. With `allowExisting`, an object
 * that is already there (same deterministic import name) counts as success.
 * Returns { created: boolean }.
 */
async function putGuideObject(objectPath, buffer, { allowExisting = false } = {}) {
  if (!isValidGuidePath(objectPath)) throw new Error('Invalid guide image path');
  if (storage.getDriver() === 'local') {
    const file = path.join(localRoot(), ...objectPath.split('/'));
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    try {
      await fs.promises.writeFile(file, buffer, { flag: 'wx' });
      return { created: true };
    } catch (err) {
      if (err.code === 'EEXIST' && allowExisting) return { created: false };
      throw err;
    }
  }
  const { error } = await getSupabaseAdmin()
    .storage.from(storage.getBucket())
    .upload(objectPath, buffer, { contentType: 'image/webp', upsert: false, cacheControl: '3600' });
  if (!error) return { created: true };
  if (allowExisting && /exist|duplicate|409/i.test(`${error.statusCode || ''} ${error.message || ''}`)) return { created: false };
  throw httpError(502, 'Could not store the image. Please try again.');
}

/** Delete one guide object. Refuses anything outside the care-guides namespace. Never throws. */
async function removeGuideObject(objectPath) {
  if (!isValidGuidePath(objectPath)) return false;
  try {
    if (storage.getDriver() === 'local') {
      await fs.promises.unlink(path.join(localRoot(), ...objectPath.split('/')));
      return true;
    }
    const { error } = await getSupabaseAdmin().storage.from(storage.getBucket()).remove([objectPath]);
    if (error) throw new Error(error.message);
    return true;
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`[guide-images] could not remove ${objectPath}: ${err.message}`);
    return false;
  }
}

/** Delete a guide object only when no article and no page slot still refers to it. */
async function removeIfUnreferenced(objectPath) {
  if (!isValidGuidePath(objectPath)) return false;
  try {
    const { rows } = await db.query(
      `SELECT (SELECT COUNT(*) FROM articles WHERE cover_image_path = $1)
            + (SELECT COUNT(*) FROM site_images WHERE image_path = $1) AS refs;`,
      [objectPath]
    );
    if (Number(rows[0].refs) > 0) return false;
  } catch (err) {
    console.warn(`[guide-images] reference check failed for ${objectPath}: ${err.message}`);
    return false; // when unsure, keep the file
  }
  return removeGuideObject(objectPath);
}

/** Can the current visitor see this guide image? Admins: always. Others: only when it is in use publicly. */
async function isVisible(objectPath, user) {
  if (user && user.role === 'ADMIN') return true;
  const { rows } = await db.query(
    `SELECT EXISTS (SELECT 1 FROM articles WHERE cover_image_path = $1 AND status = 'PUBLISHED')
         OR EXISTS (SELECT 1 FROM site_images WHERE image_path = $1) AS visible;`,
    [objectPath]
  );
  return rows[0].visible;
}

/** Send the image: local file stream, or redirect to a short-lived signed URL. */
async function sendGuideImage(objectPath, res, { isPublic }) {
  if (storage.getDriver() === 'local') {
    const file = path.join(localRoot(), ...objectPath.split('/'));
    if (!fs.existsSync(file)) return res.status(404).json({ error: 'Image not found.' });
    res.set('Cache-Control', isPublic ? 'public, max-age=300' : 'private, no-store');
    return res.sendFile(file);
  }
  const signedUrl = await storage.createSignedImageUrl(objectPath);
  if (!signedUrl) return res.status(404).json({ error: 'Image not found.' });
  res.set('Cache-Control', `private, max-age=${Math.max(0, storage.SIGNED_URL_TTL_SECONDS - 60)}`);
  return res.redirect(302, signedUrl);
}

/** Public Knowledge Hub page images (currently only the hero). */
async function getSiteImage(slot) {
  const { rows } = await db.query('SELECT image_path, image_alt FROM site_images WHERE slot = $1;', [slot]);
  if (!rows.length || !isValidGuidePath(rows[0].image_path)) return null;
  return { imageUrl: urlForPath(rows[0].image_path), alt: rows[0].image_alt };
}

module.exports = {
  ACCEPTED_INPUT,
  MAX_INPUT_BYTES,
  MIN_WIDTH,
  MIN_HEIGHT,
  OUTPUT,
  isValidGuidePath,
  urlForPath,
  newObjectPath,
  processGuideImage,
  putGuideObject,
  removeGuideObject,
  removeIfUnreferenced,
  isVisible,
  sendGuideImage,
  getSiteImage,
  localRoot,
};
