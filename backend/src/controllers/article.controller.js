const { pool } = require('../config/db');
const { missingForPublication, ARTICLE_ANIMAL_TYPES } = require('../validators/article.validator');
const guideImages = require('../services/guideImage.service');

/**
 * Pet Care Knowledge Hub (Phase 4).
 *   Public (FR-17): only PUBLISHED articles are ever returned.
 *   Admin  (FR-20): create drafts, edit, publish, unpublish, delete. Routes use requireAdmin.
 *
 * Content is plain text. The React UI renders it as text (paragraphs split on blank
 * lines) and never as HTML, so article content cannot inject markup or scripts.
 */

// The API returns a same-origin URL; the visibility-checked image route turns it into a signed URL.
const COVER_URL_SQL = `CASE WHEN a.cover_image_path IS NULL THEN NULL ELSE '/api/images/' || a.cover_image_path END AS cover_image_url`;

const PUBLIC_COLUMNS = `a.id, a.title, a.content, a.animal_type, a.category_id, c.name AS category_name,
  a.reference_title, a.reference_url, a.published_at, a.updated_at, a.cover_image_alt,
  ${COVER_URL_SQL}`;

// GET /api/article-categories (with the number of published articles in each)
async function listCategories(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT c.id, c.name, c.description,
              COUNT(a.id) FILTER (WHERE a.status = 'PUBLISHED')::int AS article_count
         FROM article_categories c
         LEFT JOIN articles a ON a.category_id = c.id
        GROUP BY c.id
        ORDER BY c.name ASC;`
    );
    res.json({ categories: result.rows, animalTypes: ARTICLE_ANIMAL_TYPES });
  } catch (err) {
    next(err);
  }
}

// GET /api/articles?search=&category_id=&animal_type=
async function listPublished(req, res, next) {
  try {
    const { search, category_id, animal_type } = req.query;
    const conditions = [`a.status = 'PUBLISHED'`];
    const values = [];

    if (typeof search === 'string' && search.trim() !== '') {
      values.push(`%${search.trim()}%`);
      conditions.push(`a.title ILIKE $${values.length}`);
    }
    if (category_id && category_id !== 'All') {
      // An unknown or malformed category simply matches nothing (empty state, not an error).
      if (typeof category_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(category_id)) {
        return res.json({ articles: [] });
      }
      values.push(category_id);
      conditions.push(`a.category_id = $${values.length}`);
    }
    if (typeof animal_type === 'string' && animal_type !== 'All' && animal_type !== '') {
      values.push(animal_type);
      conditions.push(`a.animal_type = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT ${PUBLIC_COLUMNS}
         FROM articles a JOIN article_categories c ON c.id = a.category_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY c.name ASC, a.title ASC;`,
      values
    );
    res.json({ articles: result.rows });
  } catch (err) {
    next(err);
  }
}

// GET /api/articles/:id  (drafts and unknown ids look the same: 404)
async function getPublished(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT ${PUBLIC_COLUMNS}
         FROM articles a JOIN article_categories c ON c.id = a.category_id
        WHERE a.id = $1 AND a.status = 'PUBLISHED';`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found.' });
    res.json({ article: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// ---------- Admin ----------

const EDITABLE = ['title', 'content', 'category_id', 'animal_type', 'reference_title', 'reference_url', 'cover_image_alt'];

function clean(body) {
  const out = {};
  for (const k of EDITABLE) {
    if (body[k] === undefined) continue;
    out[k] = k === 'category_id' ? body[k] : String(body[k]).trim();
  }
  return out;
}

function publicationError(res, missing) {
  return res.status(400).json({
    error: `An article cannot be published without: ${missing.join(', ')}.`,
    details: missing.map((m) => ({ field: m, message: `${m} is required to publish` })),
  });
}

async function categoryExists(id) {
  if (!id) return true;
  const r = await pool.query('SELECT 1 FROM article_categories WHERE id = $1;', [id]);
  return r.rows.length > 0;
}

const unknownCategory = (res) =>
  res.status(400).json({ error: 'Validation failed', details: [{ field: 'category_id', message: 'Choose a valid category' }] });

// GET /api/admin/articles
async function adminList(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT a.*, ${COVER_URL_SQL}, c.name AS category_name, u.name AS author_name
         FROM articles a
         LEFT JOIN article_categories c ON c.id = a.category_id
         LEFT JOIN users u ON u.id = a.author_id
        ORDER BY a.updated_at DESC;`
    );
    res.json({ articles: result.rows });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/articles/:id
async function adminGet(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT a.*, ${COVER_URL_SQL}, c.name AS category_name FROM articles a
         LEFT JOIN article_categories c ON c.id = a.category_id WHERE a.id = $1;`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found.' });
    res.json({ article: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/articles  -> always created as a DRAFT
async function adminCreate(req, res, next) {
  try {
    const a = { content: '', category_id: null, animal_type: '', reference_title: '', reference_url: '', ...clean(req.body) };
    if (!(await categoryExists(a.category_id))) return unknownCategory(res);
    const result = await pool.query(
      `INSERT INTO articles (title, content, category_id, animal_type, reference_title, reference_url, status, author_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'DRAFT', $7) RETURNING *;`,
      [a.title, a.content, a.category_id, a.animal_type, a.reference_title, a.reference_url, req.session.user.id]
    );
    res.status(201).json({ message: 'Draft saved.', article: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/articles/:id  -> a PUBLISHED article must stay complete after the edit
async function adminUpdate(req, res, next) {
  try {
    const existing = await pool.query('SELECT * FROM articles WHERE id = $1;', [req.params.id]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Article not found.' });

    const merged = { ...existing.rows[0], ...clean(req.body) };
    if (!merged.title) {
      return res.status(400).json({ error: 'Validation failed', details: [{ field: 'title', message: 'Title cannot be empty' }] });
    }
    if (!(await categoryExists(merged.category_id))) return unknownCategory(res);
    if (merged.status === 'PUBLISHED') {
      const missing = missingForPublication(merged);
      if (missing.length) return publicationError(res, missing);
    }
    if (merged.cover_image_path && String(merged.cover_image_alt || '').trim().length < 3) {
      return res.status(400).json({
        error: 'Validation failed',
        details: [{ field: 'cover_image_alt', message: 'Describe the cover image in 3–250 characters' }],
      });
    }

    const result = await pool.query(
      `UPDATE articles SET title = $1, content = $2, category_id = $3, animal_type = $4,
              reference_title = $5, reference_url = $6, cover_image_alt = $8, updated_at = CURRENT_TIMESTAMP
        WHERE id = $7 RETURNING *;`,
      [merged.title, merged.content, merged.category_id, merged.animal_type, merged.reference_title, merged.reference_url, req.params.id,
        merged.cover_image_alt ? String(merged.cover_image_alt).trim() || null : null]
    );
    res.json({ message: 'Article updated.', article: withUrl(result.rows[0]) });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/articles/:id/publish
async function adminPublish(req, res, next) {
  try {
    const existing = await pool.query('SELECT * FROM articles WHERE id = $1;', [req.params.id]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Article not found.' });
    const missing = missingForPublication(existing.rows[0]);
    if (missing.length) return publicationError(res, missing);

    const result = await pool.query(
      `UPDATE articles SET status = 'PUBLISHED', published_at = COALESCE(published_at, CURRENT_TIMESTAMP),
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1 RETURNING *;`,
      [req.params.id]
    );
    res.json({ message: 'Article published. It is now visible in Care Guides.', article: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/articles/:id/unpublish
async function adminUnpublish(req, res, next) {
  try {
    const result = await pool.query(
      `UPDATE articles SET status = 'DRAFT', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found.' });
    res.json({ message: 'Article unpublished. It is no longer public.', article: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/admin/articles/:id
async function adminDelete(req, res, next) {
  try {
    const result = await pool.query('DELETE FROM articles WHERE id = $1 RETURNING id, title, cover_image_path;', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found.' });
    // The row is gone; remove its cover only if nothing else uses the same object.
    if (result.rows[0].cover_image_path) await guideImages.removeIfUnreferenced(result.rows[0].cover_image_path);
    res.json({ message: `"${result.rows[0].title}" was deleted.`, id: result.rows[0].id });
  } catch (err) {
    next(err);
  }
}

// ---------- Cover images (admin) ----------

const withUrl = (row) => {
  const { cover_image_path: p, previous_path: _prev, ...rest } = row;
  return { ...rest, cover_image_path: p, cover_image_url: guideImages.urlForPath(p) };
};

// PUT /api/admin/articles/:id/cover-image   multipart: image (file) + cover_image_alt (text)
// Upload/replace. Order: validate -> store new object -> point the article at it -> only then
// delete the old object (if unused). A failure at any step leaves the previous image in place.
async function adminSetCover(req, res, next) {
  let newPath = null;
  try {
    const alt = String((req.body && req.body.cover_image_alt) || '').trim();
    if (alt.length < 3 || alt.length > 250) {
      return res.status(400).json({
        error: 'Please describe the image in 3–250 characters (alternative text for screen readers).',
        details: [{ field: 'cover_image_alt', message: 'Describe the image in 3–250 characters' }],
      });
    }
    if (!req.file) return res.status(400).json({ error: 'Please choose an image file to upload.' });

    const exists = await pool.query('SELECT 1 FROM articles WHERE id = $1;', [req.params.id]);
    if (!exists.rows.length) return res.status(404).json({ error: 'Article not found.' });

    const image = await guideImages.processGuideImage(req.file.buffer);
    newPath = guideImages.newObjectPath('articles');
    await guideImages.putGuideObject(newPath, image.buffer);

    let result;
    try {
      result = await pool.query(
        `UPDATE articles a SET cover_image_path = $1, cover_image_alt = $2
           FROM (SELECT id, cover_image_path AS previous_path FROM articles WHERE id = $3 FOR UPDATE) o
          WHERE a.id = o.id
          RETURNING a.*, o.previous_path;`,
        [newPath, alt, req.params.id]
      );
    } catch (dbErr) {
      await guideImages.removeGuideObject(newPath); // no orphan left behind
      throw dbErr;
    }
    if (!result.rows.length) {
      await guideImages.removeGuideObject(newPath); // article deleted meanwhile
      return res.status(404).json({ error: 'Article not found.' });
    }
    const previous = result.rows[0].previous_path;
    if (previous && previous !== newPath) await guideImages.removeIfUnreferenced(previous);

    res.json({
      message: previous ? 'Cover image replaced.' : 'Cover image added.',
      article: withUrl(result.rows[0]),
      image: { width: image.width, height: image.height, bytes: image.bytes },
    });
  } catch (err) {
    if (err.status === 400 || err.status === 502) return res.status(err.status).json({ error: err.message });
    next(err);
  }
}

// DELETE /api/admin/articles/:id/cover-image
async function adminRemoveCover(req, res, next) {
  try {
    const result = await pool.query(
      `UPDATE articles a SET cover_image_path = NULL, cover_image_alt = NULL
         FROM (SELECT id, cover_image_path AS previous_path FROM articles WHERE id = $1 FOR UPDATE) o
        WHERE a.id = o.id
        RETURNING a.*, o.previous_path;`,
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Article not found.' });
    const previous = result.rows[0].previous_path;
    if (previous) await guideImages.removeIfUnreferenced(previous);
    res.json({ message: previous ? 'Cover image removed.' : 'This guide has no cover image.', article: withUrl(result.rows[0]) });
  } catch (err) {
    next(err);
  }
}

// GET /api/knowledge-hub  -> page-level images for the public Care Guides page
async function hubInfo(req, res, next) {
  try {
    res.json({ hero: await guideImages.getSiteImage('knowledge_hub_hero') });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listCategories,
  listPublished,
  getPublished,
  adminList,
  adminGet,
  adminCreate,
  adminUpdate,
  adminPublish,
  adminUnpublish,
  adminDelete,
  adminSetCover,
  adminRemoveCover,
  hubInfo,
};
