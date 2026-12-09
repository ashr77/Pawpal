/**
 * Knowledge Hub cover images (FR-17 / FR-20 presentation).
 *
 * Image FILES live in the private Storage bucket (SUPABASE_STORAGE_BUCKET, namespace
 * "care-guides/"); only the object path and alt text are stored here. No URLs: signed URLs
 * expire and are created on demand by GET /api/images/care-guides/... .
 *
 *   articles.cover_image_path  e.g. 'care-guides/articles/guide-1765390000000-a1b2c3d4e5f6.webp'
 *   articles.cover_image_alt   description of the photo for screen readers
 *   site_images                one row per page-level image slot (e.g. the Knowledge Hub hero)
 *
 * Additive only: existing articles keep their ids, content, references and status, with no
 * image (NULL). RLS is enabled on the new table with no policies and API roles revoked,
 * matching 1700000003000 / 1700000006000 (only the Express backend reads it).
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS cover_image_path TEXT;
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS cover_image_alt VARCHAR(250);

    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'articles_cover_image_path_format') THEN
        ALTER TABLE articles ADD CONSTRAINT articles_cover_image_path_format
          CHECK (cover_image_path IS NULL OR cover_image_path ~ '^care-guides/articles/[A-Za-z0-9._-]+$');
      END IF;
    END
    $$;

    CREATE TABLE IF NOT EXISTS site_images (
      slot VARCHAR(60) PRIMARY KEY,
      image_path TEXT NOT NULL CHECK (image_path ~ '^care-guides/branding/[A-Za-z0-9._-]+$'),
      image_alt VARCHAR(250) NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE site_images ENABLE ROW LEVEL SECURITY;

    DO $$
    DECLARE api_role text;
    BEGIN
      FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
          EXECUTE format('REVOKE ALL ON TABLE public.site_images FROM %I', api_role);
        END IF;
      END LOOP;
    END
    $$;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS site_images;
    ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_cover_image_path_format;
    ALTER TABLE articles DROP COLUMN IF EXISTS cover_image_alt;
    ALTER TABLE articles DROP COLUMN IF EXISTS cover_image_path;
  `);
};
