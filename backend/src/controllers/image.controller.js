const db = require('../config/db');
const storageService = require('../services/storage.service');

/**
 * GET /api/images/:owner/:file
 *
 * Serves images stored in the PRIVATE Supabase bucket by redirecting to a short-lived
 * signed URL, after checking permissions (same visibility rules as the data itself):
 *
 *   - ADMIN users and the uploader (:owner) can always view.
 *   - Rescue report images are public (reports are public), when the report's reporter
 *     uploaded the image, or an admin did.
 *   - Pet images: the pet's owner can view (pets are owner/admin only), when the owner
 *     uploaded the image, or an admin did.
 *   - "legacy" images (old local files no record referenced) are admin-only.
 *
 * Everything else: 401 when logged out, 403 when logged in.
 */
async function getImage(req, res, next) {
  try {
    const { owner, file } = req.params;
    if (!storageService.isValidOwner(owner) || !storageService.isValidFilename(file)) {
      return res.status(404).json({ error: 'Image not found.' });
    }

    const key = `${owner}/${file}`;
    const imageUrl = storageService.imageUrlForKey(key);
    const user = req.session && req.session.user;
    const uploader = owner.toLowerCase();

    let allowed = Boolean(user && (user.role === 'ADMIN' || String(user.id).toLowerCase() === uploader));

    if (!allowed && uploader !== 'legacy') {
      const { rows } = await db.query(
        `SELECT
           EXISTS (
             SELECT 1 FROM rescue_reports r
             WHERE r.image_url = $1
               AND (r.reporter_id = $2::uuid OR EXISTS (SELECT 1 FROM users u WHERE u.id = $2::uuid AND u.role = 'ADMIN'))
           ) AS public_report,
           EXISTS (
             SELECT 1 FROM pets p
             WHERE p.image_url = $1 AND p.owner_id = $3::uuid
               AND (p.owner_id = $2::uuid OR EXISTS (SELECT 1 FROM users u WHERE u.id = $2::uuid AND u.role = 'ADMIN'))
           ) AS own_pet;`,
        [imageUrl, uploader, user ? user.id : null]
      );
      allowed = rows[0].public_report || rows[0].own_pet;
    }

    if (!allowed) {
      return user
        ? res.status(403).json({ error: 'You do not have permission to view this image.' })
        : res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const signedUrl = await storageService.createSignedImageUrl(key);
    if (!signedUrl) {
      return res.status(404).json({ error: 'Image not found.' });
    }

    // Browser may reuse the redirect for a while, but less than the signed URL lifetime.
    res.set('Cache-Control', `private, max-age=${Math.max(0, storageService.SIGNED_URL_TTL_SECONDS - 60)}`);
    return res.redirect(302, signedUrl);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getImage };
