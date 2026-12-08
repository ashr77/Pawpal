/**
 * Enable Row Level Security (RLS) on every PawPal table.
 *
 * Why: on Supabase, every table in the public schema is reachable through the
 * auto-generated Data API (PostgREST) with the public anon key. Enabling RLS
 * with NO policies makes that API unable to read or write any row (deny by default).
 *
 * The Express backend connects as the table owner, and owners bypass RLS
 * (it is ENABLEd, not FORCEd), so application behaviour is unchanged on both
 * Supabase and local Docker PostgreSQL.
 *
 * Defense in depth (Supabase only): revoke the default table privileges that
 * Supabase grants to the API roles `anon` and `authenticated` (e.g. TRUNCATE is
 * not covered by RLS). These roles do not exist on plain PostgreSQL, so that
 * step is skipped locally. `service_role` is left untouched.
 */

const TABLES = [
  'users',
  'rescue_reports',
  'rescue_updates',
  'help_offers',
  'pets',
  'pet_health_records',
  'clinics',
  'session',
  'pgmigrations',
];

const tableArray = `ARRAY[${TABLES.map((t) => `'${t}'`).join(', ')}]`;

exports.up = (pgm) => {
  pgm.sql(`
    DO $$
    DECLARE
      t text;
      api_role text;
    BEGIN
      FOREACH t IN ARRAY ${tableArray} LOOP
        IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
          EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

          FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
              EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t, api_role);
            END IF;
          END LOOP;
        END IF;
      END LOOP;
    END
    $$;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DO $$
    DECLARE
      t text;
      api_role text;
    BEGIN
      FOREACH t IN ARRAY ${tableArray} LOOP
        IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
          EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t);

          -- Restore Supabase's default grants for the API roles.
          FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
              EXECUTE format('GRANT ALL ON TABLE public.%I TO %I', t, api_role);
            END IF;
          END LOOP;
        END IF;
      END LOOP;
    END
    $$;
  `);
};
