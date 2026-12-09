#!/usr/bin/env node
/**
 * Import the prepared Care Guide photographs into Storage and link them to the EXISTING articles.
 *
 *   node scripts/import-guide-images.js                          # dry run (default): checks only, changes nothing
 *   node scripts/import-guide-images.js --apply                  # local / test database
 *   node scripts/import-guide-images.js --apply --confirm-live   # required when DATABASE_URL is Supabase
 *   --source "<folder>"   folder with the photographs (default: ../cat dog pics, which is Git-ignored)
 *
 * Target = whatever backend/.env (or the test env) configures: DATABASE_URL + STORAGE_DRIVER.
 *
 * Safe and idempotent:
 *   - Each photo is identified by its SHA-256 content hash (verified by eye beforehand), not by its
 *     file name. A file whose content differs is refused.
 *   - Articles are matched by exact title AND category; ids, content, references, status and
 *     timestamps are never changed. Only cover_image_path / cover_image_alt are set, and only
 *     where the article has NO image yet (an administrator's image is never overwritten).
 *   - Object names derive from the photo hash, so a re-run uploads nothing twice and never
 *     creates articles. Objects are written with upsert disabled.
 *   - Nothing is deleted, except an object this run created itself if linking it then failed.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isLocal } = require('./lib/pg-tools');

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const CONFIRM_LIVE = args.includes('--confirm-live');
const sourceArg = args.indexOf('--source');
const SOURCE = path.resolve(__dirname, '..', sourceArg >= 0 ? args[sourceArg + 1] : '../cat dog pics');

// Photo → target. sha256 = full hash of the original file in "cat dog pics/".
const MANIFEST = [
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_43 AM-1.png',
    sha256: 'd2a7da8f4c1f6cc9542a439b752fea8e1c08ead1854387f18e1278f2a2c9240b',
    slot: 'knowledge_hub_hero',
    alt: 'A tabby cat and a golden retriever resting together on a rug in a sunny living room',
  },
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_44 AM-2.png',
    sha256: '2a14b814e5ccc5ac24fa337ca6e8a57bb4867d70ada276f2fb69a5c072e308ba',
    article: { title: 'Everyday foods that are dangerous for cats and dogs', category: 'Harmful Foods' },
    alt: 'A cat and a dog at a kitchen table beside chocolate, garlic and onions, foods that are harmful to pets',
  },
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_45 AM-3.png',
    sha256: 'df3c487db94af5588ac93951c701427b5aa58578485c1a56dba91d40a06e2d61',
    article: { title: 'Grooming and hygiene basics for cats', category: 'Hygiene & Grooming' },
    alt: 'An orange cat with its eyes closed while a person gently brushes its coat',
  },
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_46 AM-4.png',
    sha256: '625caa40e34ac256e4e73dae0640bb6c6ffcf7cd8fa41c8fec5fdc0f6705ccd4',
    article: { title: 'Feeding pet birds safely', category: 'Nutrition' },
    alt: 'A green budgerigar on a perch next to a bowl of seeds, leafy greens and apple slices',
  },
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_47 AM-5.png',
    sha256: 'aecaee69b9978779eb45c20d3c092f443d9f1d6de42214d7dae87866bbe62f8d',
    article: { title: 'What should a pet rabbit eat? Hay, greens and fresh water', category: 'Nutrition' },
    alt: 'A rabbit eating leafy greens from a bowl of fresh greens and hay',
  },
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_48 AM-6.png',
    sha256: '644526b7ce11827ed6a7476776eca87ab428b3ac65b428b451188851e34147e5',
    article: { title: 'Vaccination basics for dogs and cats', category: 'Vaccination & Prevention' },
    alt: 'A veterinarian giving a calm golden retriever a vaccination at a clinic',
  },
  {
    file: 'ChatGPT Image Dec 10, 2026, 12_46_49 AM-7.png',
    sha256: '168ba263b1b566cea9af60707f1f672b41c905cdbf51e82941638a85386f989b',
    article: { title: 'When should my cat see a vet? Common warning signs', category: 'Warning Signs' },
    alt: 'A veterinarian gently examining a tabby cat on a clinic table',
  },
];

async function main() {
  // Load the app's configuration (backend/.env) unless a test preload already set things up.
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const db = require('../src/config/db');
  const storage = require('../src/services/storage.service');
  const guideImages = require('../src/services/guideImage.service');

  // Anything that is not a local database counts as live.
  const live = db.isSupabaseHost(process.env.DATABASE_URL || '') || !isLocal(process.env.DATABASE_URL || '');
  const driver = storage.getDriver();
  console.log(`Target database: ${live ? 'SUPABASE (live)' : 'local/test'} · storage: ${driver}${driver === 'supabase' ? ` (bucket ${storage.getBucket()}, private)` : ` (${guideImages.localRoot()})`}`);
  console.log(APPLY ? 'Mode: APPLY' : 'Mode: DRY RUN (no changes; add --apply to import)');
  if (APPLY && live && !CONFIRM_LIVE) throw new Error('DATABASE_URL is the live Supabase database. Add --confirm-live (only after approval).');
  if (APPLY && live && driver !== 'supabase') throw new Error('Live database but STORAGE_DRIVER is not "supabase"; refusing to store images locally.');

  // Schema check: before migration 1700000008000 a dry run still reports the plan (no images yet).
  const schema = (await db.query(
    `SELECT to_regclass('public.site_images') IS NOT NULL AS has_slots,
            EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_name = 'articles' AND column_name = 'cover_image_path') AS has_cover`
  )).rows[0];
  const migrated = schema.has_slots && schema.has_cover;
  if (!migrated) {
    if (APPLY) throw new Error('Migration 1700000008000_add-care-guide-images has not been applied to this database yet.');
    console.log('Note: migration 1700000008000 not applied yet; assuming no existing images.');
  }

  const summary = [];
  const row = (m, status, detail = '') => summary.push({ target: m.slot ? `hero (${m.slot})` : m.article.title, status, detail });

  for (const m of MANIFEST) {
    const file = path.join(SOURCE, m.file);
    if (!fs.existsSync(file)) { row(m, 'MISSING FILE', m.file); continue; }
    const original = await fs.promises.readFile(file);
    const hash = crypto.createHash('sha256').update(original).digest('hex');
    if (hash !== m.sha256) { row(m, 'REFUSED', 'file content differs from the verified photo'); continue; }
    const objectPath = guideImages.newObjectPath(m.slot ? 'branding' : 'articles', hash);

    // Find the target and decide what to do (read-only so far).
    let articleId = null;
    if (m.article) {
      const { rows } = await db.query(
        `SELECT a.id, ${migrated ? 'a.cover_image_path' : 'NULL::text AS cover_image_path'} FROM articles a JOIN article_categories c ON c.id = a.category_id
          WHERE a.title = $1 AND c.name = $2;`,
        [m.article.title, m.article.category]
      );
      if (rows.length === 0) { row(m, 'NOT FOUND', 'no article with this title and category'); continue; }
      if (rows.length > 1) { row(m, 'SKIPPED', `${rows.length} matching articles (ambiguous)`); continue; }
      if (rows[0].cover_image_path === objectPath) { row(m, 'UNCHANGED', 'already imported'); continue; }
      if (rows[0].cover_image_path) { row(m, 'KEPT', 'article already has an image (not overwritten)'); continue; }
      articleId = rows[0].id;
    } else {
      const { rows } = migrated ? await db.query('SELECT image_path FROM site_images WHERE slot = $1;', [m.slot]) : { rows: [] };
      if (rows[0] && rows[0].image_path === objectPath) { row(m, 'UNCHANGED', 'already imported'); continue; }
      if (rows[0]) { row(m, 'KEPT', 'slot already has an image (not overwritten)'); continue; }
    }

    const image = await guideImages.processGuideImage(original);
    const sizes = `${image.width}×${image.height} WebP, ${Math.round(image.bytes / 1024)} KB (from ${Math.round(original.length / 1024)} KB)`;
    if (!APPLY) { row(m, 'WOULD IMPORT', `${sizes} → ${objectPath}`); continue; }

    const { created } = await guideImages.putGuideObject(objectPath, image.buffer, { allowExisting: true });
    try {
      const result = m.article
        ? await db.query(
            'UPDATE articles SET cover_image_path = $1, cover_image_alt = $2 WHERE id = $3 AND cover_image_path IS NULL;',
            [objectPath, m.alt, articleId]
          )
        : await db.query(
            'INSERT INTO site_images (slot, image_path, image_alt) VALUES ($1, $2, $3) ON CONFLICT (slot) DO NOTHING;',
            [m.slot, objectPath, m.alt]
          );
      if (result.rowCount === 0) {
        if (created) await guideImages.removeIfUnreferenced(objectPath);
        row(m, 'KEPT', 'an image was set concurrently (not overwritten)');
        continue;
      }
    } catch (err) {
      if (created) await guideImages.removeIfUnreferenced(objectPath);
      throw err;
    }
    row(m, 'IMPORTED', `${sizes}${created ? '' : ' (object already existed, linked)'}`);
  }

  console.log('');
  for (const s of summary) console.log(`${s.status.padEnd(13)} ${s.target}${s.detail ? ` · ${s.detail}` : ''}`);
  const count = (st) => summary.filter((s) => s.status === st).length;
  console.log(`\n${APPLY ? `Imported ${count('IMPORTED')}` : `Would import ${count('WOULD IMPORT')}`}, unchanged ${count('UNCHANGED')}, kept ${count('KEPT')}, problems ${summary.length - count('IMPORTED') - count('WOULD IMPORT') - count('UNCHANGED') - count('KEPT')}.`);
  await db.pool.end();
  if (summary.some((s) => ['MISSING FILE', 'REFUSED', 'NOT FOUND', 'SKIPPED'].includes(s.status))) process.exitCode = 2;
}

main().catch((err) => {
  console.error(`Import failed: ${err.message}`);
  process.exit(1);
});
