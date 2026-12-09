const { z } = require('zod');

const ARTICLE_ANIMAL_TYPES = ['Cat', 'Dog', 'Bird', 'Rabbit', 'General'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Drafts may be incomplete (FR-20 "create drafts"), so every field except the title is
 * optional here. The completeness rule is applied whenever an article is, or stays,
 * PUBLISHED: see missingForPublication().
 */
const text = (max) => z.string({ invalid_type_error: 'Must be text' }).max(max, `Must be ${max} characters or fewer`);

const fields = {
  title: text(200),
  content: text(20000),
  category_id: z
    .union([z.string(), z.null()])
    .transform((v) => (v == null || v.trim() === '' ? null : v.trim()))
    .refine((v) => v === null || UUID.test(v), { message: 'Choose a valid category' }),
  animal_type: z.union([z.enum(ARTICLE_ANIMAL_TYPES), z.literal('')], {
    errorMap: () => ({ message: `Animal type must be one of: ${ARTICLE_ANIMAL_TYPES.join(', ')}` }),
  }),
  reference_title: text(300),
  reference_url: z
    .string()
    .max(2000)
    .refine((v) => v.trim() === '' || /^https?:\/\/[^\s]+$/i.test(v.trim()), {
      message: 'Reference link must be a full http(s) URL',
    }),
  // Alternative text for the cover image (the image itself is uploaded separately).
  cover_image_alt: z.union([text(250), z.null()]),
};

const optionalized = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()]));

const createArticleSchema = z
  .object({ ...optionalized, title: text(200).refine((v) => v.trim() !== '', { message: 'A draft needs at least a title' }) })
  .strict();

const updateArticleSchema = z
  .object(optionalized)
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: 'Provide at least one field to update' });

/** Fields that must be present before an article can be public (FR-20 AC-01). */
function missingForPublication(a) {
  const blank = (v) => v === null || v === undefined || String(v).trim() === '';
  const labels = [
    ['title', 'title'],
    ['content', 'content'],
    ['category_id', 'category'],
    ['animal_type', 'animal type'],
    ['reference_title', 'reference title'],
    ['reference_url', 'reference link'],
  ];
  return labels.filter(([k]) => blank(a[k])).map(([, label]) => label);
}

module.exports = {
  ARTICLE_ANIMAL_TYPES,
  createArticleSchema,
  updateArticleSchema,
  missingForPublication,
};
