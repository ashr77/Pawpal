const db = require('../config/db');
const storageService = require('../services/storage.service');
const guideImages = require('../services/guideImage.service');

/**
 * GET /api/images/:owner/:file
 *
 * Serves images stored in the PRIVATE Supabase bucket by redirecting to a short-lived
 * signed URL, after checking permissions (same visibility rules as the data itself):
 *
 *   - ADMIN users and the uploader (:owner) can always view.
 *   - Rescue report images are public while the report is not hidden by a moderator, when the report's reporter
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
               AND r.is_hidden = false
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

/**
 * GET /api/images/care-guides/:folder/:file
 *
 * Care Guide images (Knowledge Hub). Same model as above: visibility check, then a short-lived
 * signed URL (or the local file). Visible to everyone while a PUBLISHED article (or a page
 * slot such as the Knowledge Hub hero) uses the image; images of drafts and unused images are
 * admin-only and look like "not found" to everyone else.
 */
async function getGuideImage(req, res, next) {
  try {
    const objectPath = `care-guides/${req.params.folder}/${req.params.file}`;
    if (!guideImages.isValidGuidePath(objectPath)) return res.status(404).json({ error: 'Image not found.' });
    const user = req.session && req.session.user;
    const isAdmin = Boolean(user && user.role === 'ADMIN');
    const publiclyVisible = await guideImages.isVisible(objectPath, null);
    if (!publiclyVisible && !isAdmin) return res.status(404).json({ error: 'Image not found.' });
    return await guideImages.sendGuideImage(objectPath, res, { isPublic: publiclyVisible });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getImage, getGuideImage };
