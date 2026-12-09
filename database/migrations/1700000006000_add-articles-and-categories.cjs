/**
 * Phase 4 / FR-17 / FR-20: Pet Care Knowledge Hub.
 *
 * article_categories: administrator-defined subjects (seeded below; reference data).
 * articles: educational articles. DRAFT until an administrator publishes them.
 *
 * Publishing requires a title, content, category, animal type and an identifiable
 * reference (title + link). This is enforced in the API and, as a safety net, by the
 * CHECK constraint below.
 *
 * Row Level Security is enabled with no policies (deny-all for Supabase's public Data
 * API), matching migration 1700000003000. Only the Express backend reads these tables.
 */
const CATEGORIES = [
  ['General Pet Care', 'Everyday care, routines and responsible ownership'],
  ['Nutrition', 'Feeding, diet and fresh water'],
  ['Harmful Foods', 'Foods and substances that are dangerous to animals'],
  ['Hygiene & Grooming', 'Brushing, nails, ears, teeth and bathing'],
  ['Vaccination & Prevention', 'Vaccines, deworming and preventive care'],
  ['Warning Signs', 'Signs that an animal needs veterinary attention'],
  ['Rescue & Safety', 'Safe rescue practices and animal safety'],
];

exports.up = (pgm) => {
  const q = (s) => `'${s.replace(/'/g, "''")}'`;
  const values = CATEGORIES.map(([n, d]) => `(${q(n)}, ${q(d)})`).join(',\n      ');
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS article_categories (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS articles (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      category_id UUID REFERENCES article_categories(id) ON DELETE RESTRICT,
      author_id UUID REFERENCES users(id) ON DELETE SET NULL,
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      animal_type VARCHAR(50) NOT NULL DEFAULT ''
        CHECK (animal_type IN ('', 'Cat', 'Dog', 'Bird', 'Rabbit', 'General')),
      reference_title VARCHAR(300) NOT NULL DEFAULT '',
      reference_url TEXT NOT NULL DEFAULT '',
      status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
      published_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT articles_title_not_blank CHECK (btrim(title) <> ''),
      CONSTRAINT articles_published_complete CHECK (
        status <> 'PUBLISHED' OR (
          category_id IS NOT NULL AND btrim(content) <> '' AND animal_type <> ''
          AND btrim(reference_title) <> '' AND btrim(reference_url) <> ''
        )
      )
    );

    CREATE INDEX IF NOT EXISTS idx_articles_public
      ON articles (category_id, animal_type) WHERE status = 'PUBLISHED';
    CREATE INDEX IF NOT EXISTS idx_articles_author ON articles (author_id);

    INSERT INTO article_categories (name, description) VALUES
      ${values}
    ON CONFLICT (name) DO NOTHING;

    ALTER TABLE article_categories ENABLE ROW LEVEL SECURITY;
    ALTER TABLE articles ENABLE ROW LEVEL SECURITY;

    DO $$
    DECLARE api_role text; t text;
    BEGIN
      FOREACH t IN ARRAY ARRAY['article_categories', 'articles'] LOOP
        FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t, api_role);
          END IF;
        END LOOP;
      END LOOP;
    END
    $$;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS articles;
    DROP TABLE IF EXISTS article_categories;
  `);
};
