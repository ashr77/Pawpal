/**
 * Care Guide cover images: upload, replace, remove, delete cleanup, validation, permissions,
 * visibility of draft images, the public hero endpoint, and the idempotent import script.
 * Local storage driver in a temp folder, plus the Supabase driver against the in-memory mock.
 * Never touches live Supabase.
 */
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const sharp = require('sharp');
const db = require('../src/config/db');
const guideImages = require('../src/services/guideImage.service');
const { setSupabaseAdminForTests } = require('../src/config/supabase');
const { createMockSupabase } = require('./helpers/mock-supabase');
const { newUser, adminAgent, anon } = require('./helpers/accounts');
const { GIF, PNG } = require('./helpers/images');

const photo = (w = 1600, h = 900, format = 'png', color = '#c8734f') =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } })[format]().toBuffer();
const fileOf = (p) => path.join(guideImages.localRoot(), ...p.split('/'));
const pathOf = (url) => url.replace('/api/images/', '');

describe('Care Guide cover images', () => {
  let admin;
  let user;
  let categoryId;
  const created = [];

  const createArticle = async (extra = {}) => {
    const res = await admin.agent.post('/api/admin/articles').send({
      title: `Cover test ${Date.now()} ${Math.random().toString(16).slice(2, 6)}`,
      content: 'Educational text.',
      category_id: categoryId,
      animal_type: 'Cat',
      reference_title: 'Reference (ASPCA)',
      reference_url: 'https://www.aspca.org/',
      ...extra,
    });
    assert.equal(res.status, 201);
    created.push(res.body.article.id);
    return res.body.article;
  };
  const putCover = (agent, id, buffer, alt = 'A cat being brushed', name = 'photo.png', type = 'image/png') => {
    const req = agent.put(`/api/admin/articles/${id}/cover-image`);
    if (alt !== null) req.field('cover_image_alt', alt);
    return buffer ? req.attach('image', buffer, { filename: name, contentType: type }) : req;
  };

  before(async () => {
    admin = { agent: await adminAgent() };
    user = await newUser('guideImg');
    categoryId = (await anon().get('/api/article-categories')).body.categories.find((c) => c.name === 'Warning Signs').id;
  });

  after(async () => {
    for (const id of created) await admin.agent.delete(`/api/admin/articles/${id}`);
  });

  test('new and existing articles work without an image', async () => {
    const a = await createArticle();
    assert.equal(a.cover_image_path, null);
    const pub = await admin.agent.patch(`/api/admin/articles/${a.id}/publish`);
    assert.equal(pub.status, 200, 'an image is not required to publish');
    const res = await anon().get(`/api/articles/${a.id}`);
    assert.equal(res.body.article.cover_image_url, null);
    assert.equal(res.body.article.cover_image_alt, null);
    assert.equal(res.body.article.cover_image_path, undefined, 'raw storage path is not part of the public API');
  });

  test('upload: validated, optimised to WebP ≤1200 px, stored outside /uploads, linked by path', async () => {
    const a = await createArticle();
    const res = await putCover(admin.agent, a.id, await photo(2400, 1350));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.match(res.body.article.cover_image_path, /^care-guides\/articles\/guide-\d+-[0-9a-f]{12}\.webp$/);
    assert.deepEqual([res.body.image.width, res.body.image.height], [1200, 675]);
    const stored = await fs.promises.readFile(fileOf(res.body.article.cover_image_path));
    const meta = await sharp(stored).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, 1200);
    // Database holds the object path and alt text only (no URL, no image bytes).
    const row = (await db.query('SELECT cover_image_path, cover_image_alt FROM articles WHERE id = $1', [a.id])).rows[0];
    assert.equal(row.cover_image_path, res.body.article.cover_image_path);
    assert.equal(row.cover_image_alt, 'A cat being brushed');
    // Small images are kept at their size (never enlarged); portrait images are not cropped.
    const b = await createArticle();
    const portrait = await putCover(admin.agent, b.id, await photo(700, 1000, 'jpeg'), 'Portrait', 'p.jpg', 'image/jpeg');
    assert.equal(portrait.status, 200);
    assert.deepEqual([portrait.body.image.width, portrait.body.image.height], [700, 1000]);
  });

  test('draft images are admin-only; published images are public; listing exposes the URL', async () => {
    const a = await createArticle();
    const up = await putCover(admin.agent, a.id, await photo());
    const url = up.body.article.cover_image_url;
    assert.equal((await anon().get(url)).status, 404, 'draft image hidden from visitors');
    assert.equal((await user.agent.get(url)).status, 404, 'draft image hidden from ordinary users');
    const adminView = await admin.agent.get(url);
    assert.equal(adminView.status, 200);
    assert.match(adminView.headers['cache-control'], /no-store/);

    await admin.agent.patch(`/api/admin/articles/${a.id}/publish`);
    const pub = await anon().get(url);
    assert.equal(pub.status, 200);
    assert.equal(pub.headers['content-type'], 'image/webp');
    const listed = (await anon().get('/api/articles')).body.articles.find((x) => x.id === a.id);
    assert.equal(listed.cover_image_url, url);
    assert.equal(listed.cover_image_alt, 'A cat being brushed');

    await admin.agent.patch(`/api/admin/articles/${a.id}/unpublish`);
    assert.equal((await anon().get(url)).status, 404, 'unpublishing hides the image again');
    // Not reachable through the public static folder either.
    assert.equal((await anon().get(`/uploads/${path.basename(url)}`)).status, 404);
  });

  test('replace keeps the article consistent and deletes the old object only afterwards', async () => {
    const a = await createArticle();
    const first = (await putCover(admin.agent, a.id, await photo())).body.article.cover_image_path;
    const res = await putCover(admin.agent, a.id, await photo(1600, 900, 'webp', '#3a6b8f'), 'New photo', 'n.webp', 'image/webp');
    assert.equal(res.status, 200);
    assert.equal(res.body.message, 'Cover image replaced.');
    const second = res.body.article.cover_image_path;
    assert.notEqual(second, first);
    assert.ok(fs.existsSync(fileOf(second)));
    assert.ok(!fs.existsSync(fileOf(first)), 'old object removed after the switch');

    // A failed replacement leaves the current image untouched.
    const bad = await putCover(admin.agent, a.id, Buffer.from('not an image'), 'x x x', 'evil.png', 'image/png');
    assert.equal(bad.status, 400);
    const row = (await db.query('SELECT cover_image_path FROM articles WHERE id = $1', [a.id])).rows[0];
    assert.equal(row.cover_image_path, second);
    assert.ok(fs.existsSync(fileOf(second)));
  });

  test('a shared object is never deleted while another article still uses it', async () => {
    const a = await createArticle();
    const b = await createArticle();
    const p = (await putCover(admin.agent, a.id, await photo())).body.article.cover_image_path;
    await db.query("UPDATE articles SET cover_image_path = $1, cover_image_alt = 'shared' WHERE id = $2", [p, b.id]);
    await admin.agent.delete(`/api/admin/articles/${a.id}/cover-image`);
    assert.ok(fs.existsSync(fileOf(p)), 'still used by b');
    await admin.agent.delete(`/api/admin/articles/${b.id}`);
    assert.ok(!fs.existsSync(fileOf(p)), 'removed once unused');
  });

  test('remove and article delete clean up the image', async () => {
    const a = await createArticle();
    const p = (await putCover(admin.agent, a.id, await photo())).body.article.cover_image_path;
    const rm = await admin.agent.delete(`/api/admin/articles/${a.id}/cover-image`);
    assert.equal(rm.status, 200);
    assert.equal(rm.body.article.cover_image_url, null);
    assert.equal(rm.body.article.cover_image_alt, null);
    assert.ok(!fs.existsSync(fileOf(p)));

    const b = await createArticle();
    const q = (await putCover(admin.agent, b.id, await photo())).body.article.cover_image_path;
    assert.equal((await admin.agent.delete(`/api/admin/articles/${b.id}`)).status, 200);
    assert.ok(!fs.existsSync(fileOf(q)));
  });

  test('invalid, malformed, unsupported, too small and oversized files are rejected', async () => {
    const a = await createArticle();
    const cases = [
      [Buffer.from('<script>alert(1)</script>'), 'x.png', 'image/png', /Unsupported/],
      [GIF, 'a.gif', 'image/gif', /Unsupported/],
      [Buffer.from('plain text'), 'a.txt', 'text/plain', /Unsupported/],
      [PNG, 'tiny.png', 'image/png', /too small/],
      [Buffer.concat([PNG.subarray(0, 40), Buffer.alloc(100)]), 'broken.png', 'image/png', /damaged|small/],
      [Buffer.alloc(9 * 1024 * 1024, 1), 'big.png', 'image/png', /too large/],
    ];
    for (const [buf, name, type, msg] of cases) {
      const res = await putCover(admin.agent, a.id, buf, 'Some alt text', name, type);
      assert.equal(res.status, 400, name);
      assert.match(res.body.error, msg, name);
    }
    const noAlt = await putCover(admin.agent, a.id, await photo(), '');
    assert.equal(noAlt.status, 400);
    assert.match(noAlt.body.error, /describe the image/i);
    assert.equal((await putCover(admin.agent, a.id, null)).status, 400, 'no file');
    const row = (await db.query('SELECT cover_image_path FROM articles WHERE id = $1', [a.id])).rows[0];
    assert.equal(row.cover_image_path, null, 'nothing stored');
  });

  test('only administrators can upload, replace or remove images', async () => {
    const a = await createArticle();
    const img = await photo();
    assert.equal((await putCover(anon(), a.id, img)).status, 401);
    assert.equal((await putCover(user.agent, a.id, img)).status, 403);
    assert.equal((await anon().delete(`/api/admin/articles/${a.id}/cover-image`)).status, 401);
    assert.equal((await user.agent.delete(`/api/admin/articles/${a.id}/cover-image`)).status, 403);
    assert.equal((await user.agent.patch(`/api/admin/articles/${a.id}`).send({ cover_image_alt: 'x' })).status, 403);
    assert.equal((await putCover(admin.agent, '00000000-0000-4000-8000-000000000000', img)).status, 404);
  });

  test('image route rejects unsafe paths and never serves report/pet keys as guide images', async () => {
    for (const p of ['care-guides/articles/..%2F..%2F.env', 'care-guides/secret/guide-1.webp', 'care-guides/articles/img-1.webp']) {
      assert.equal((await anon().get(`/api/images/${p}`)).status, 404, p);
    }
    assert.throws(() => guideImages.newObjectPath('../x'));
    assert.equal(await guideImages.removeGuideObject('legacy/img-1765000000000-aaaaaaaaaaaa.png'), false, 'outside namespace');
  });

  test('alt text can be edited, but not cleared while an image exists', async () => {
    const a = await createArticle();
    await putCover(admin.agent, a.id, await photo());
    const ok = await admin.agent.patch(`/api/admin/articles/${a.id}`).send({ cover_image_alt: 'A tabby cat at the vet' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.article.cover_image_alt, 'A tabby cat at the vet');
    assert.ok(ok.body.article.cover_image_url);
    assert.equal((await admin.agent.patch(`/api/admin/articles/${a.id}`).send({ cover_image_alt: '' })).status, 400);
  });

  test('hero endpoint is public and returns null until a hero is configured', async () => {
    await db.query("DELETE FROM site_images WHERE slot = 'knowledge_hub_hero'");
    const res = await anon().get('/api/knowledge-hub');
    assert.equal(res.status, 200);
    assert.equal(res.body.hero, null);
  });
});

describe('Care Guide images with the Supabase driver (mocked Storage)', () => {
  const originalDriver = process.env.STORAGE_DRIVER;
  const mock = createMockSupabase();
  let admin;
  let id;

  before(async () => {
    process.env.STORAGE_DRIVER = 'supabase';
    setSupabaseAdminForTests(mock);
    admin = { agent: await adminAgent() };
    const categoryId = (await anon().get('/api/article-categories')).body.categories.find((c) => c.name === 'Nutrition').id;
    id = (await admin.agent.post('/api/admin/articles').send({
      title: `Supabase cover ${Date.now()}`, content: 'Text', category_id: categoryId, animal_type: 'Dog',
      reference_title: 'Ref (RSPCA)', reference_url: 'https://www.rspca.org.uk/',
    })).body.article.id;
  });

  after(async () => {
    await admin.agent.delete(`/api/admin/articles/${id}`);
    setSupabaseAdminForTests(null);
    process.env.STORAGE_DRIVER = originalDriver;
  });

  test('stores in the private bucket under care-guides/, serves via signed URL, removes only guide objects', async () => {
    const up = await admin.agent.put(`/api/admin/articles/${id}/cover-image`).field('cover_image_alt', 'A dog')
      .attach('image', await photo(), { filename: 'd.png', contentType: 'image/png' });
    assert.equal(up.status, 200, JSON.stringify(up.body));
    const key = up.body.article.cover_image_path;
    assert.ok(mock.objects.has(key));
    const call = mock.calls.upload.find((c) => c.key === key);
    assert.equal(call.opts.upsert, false);
    assert.equal(call.opts.contentType, 'image/webp');

    assert.equal((await anon().get(`/api/images/${key}`)).status, 404, 'draft: hidden');
    await admin.agent.patch(`/api/admin/articles/${id}/publish`);
    const res = await anon().get(`/api/images/${key}`);
    assert.equal(res.status, 302);
    assert.ok(res.headers.location.includes(key));

    const second = await admin.agent.put(`/api/admin/articles/${id}/cover-image`).field('cover_image_alt', 'A dog again')
      .attach('image', await photo(1600, 900, 'png', '#123456'), { filename: 'd2.png', contentType: 'image/png' });
    assert.equal(second.status, 200);
    assert.deepEqual(mock.calls.remove.flat(), [key], 'old object removed after the switch');
    assert.ok(mock.calls.remove.flat().every((k) => k.startsWith('care-guides/')));
  });

  test('a storage failure returns 502 and keeps the current image', async () => {
    const before = (await db.query('SELECT cover_image_path FROM articles WHERE id = $1', [id])).rows[0].cover_image_path;
    mock.failNextUpload = true;
    const res = await admin.agent.put(`/api/admin/articles/${id}/cover-image`).field('cover_image_alt', 'A dog')
      .attach('image', await photo(), { filename: 'd.png', contentType: 'image/png' });
    assert.equal(res.status, 502);
    const after = (await db.query('SELECT cover_image_path FROM articles WHERE id = $1', [id])).rows[0].cover_image_path;
    assert.equal(after, before);
  });
});

describe('import-guide-images script (test database, temp storage)', () => {
  const realSource = path.resolve(__dirname, '../../cat dog pics');
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawpal-guide-import-'));
  const titles = [
    'Everyday foods that are dangerous for cats and dogs',
    'Grooming and hygiene basics for cats',
    'Feeding pet birds safely',
    'What should a pet rabbit eat? Hay, greens and fresh water',
    'Vaccination basics for dogs and cats',
    'When should my cat see a vet? Common warning signs',
  ];
  const run = (...args) => {
    try {
      return { code: 0, out: execFileSync(process.execPath, ['--require', './test/setup/test-env.js', 'scripts/import-guide-images.js', ...args], {
        cwd: path.join(__dirname, '..'), env: { ...process.env, PAWPAL_TEST_GUIDE_STORAGE_DIR: storageDir }, encoding: 'utf8',
      }) };
    } catch (err) {
      return { code: err.status, out: `${err.stdout}${err.stderr}` };
    }
  };
  const reset = () => Promise.all([
    db.query('UPDATE articles SET cover_image_path = NULL, cover_image_alt = NULL WHERE title = ANY($1)', [titles]),
    db.query("DELETE FROM site_images WHERE slot = 'knowledge_hub_hero'"),
  ]);
  const snapshot = async () => (await db.query(
    'SELECT id, title, content, status, reference_url, updated_at, published_at FROM articles WHERE title = ANY($1) ORDER BY title', [titles]
  )).rows;

  const originalDir = process.env.GUIDE_STORAGE_DIR;
  before(async () => {
    process.env.GUIDE_STORAGE_DIR = storageDir; // the in-process API serves what the script stored
    await reset();
  });
  after(async () => {
    await reset();
    process.env.GUIDE_STORAGE_DIR = originalDir;
  });

  test('refuses a file whose content is not the verified photo, and dry run changes nothing', async () => {
    const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'pawpal-fake-src-'));
    fs.writeFileSync(path.join(fake, 'ChatGPT Image Dec 10, 2026, 12_46_44 AM-2.png'), await photo());
    const res = run('--apply', '--source', fake);
    assert.equal(res.code, 2);
    assert.match(res.out, /REFUSED\s+Everyday foods/);
    assert.match(res.out, /MISSING FILE/);
    const rows = (await db.query('SELECT COUNT(*)::int AS n FROM articles WHERE cover_image_path IS NOT NULL AND title = ANY($1)', [titles])).rows[0];
    assert.equal(rows.n, 0);
  });

  test('imports the six covers and the hero once, preserving articles; re-run is a no-op', { skip: !fs.existsSync(realSource) && 'photos folder not present' }, async () => {
    const beforeRows = await snapshot();
    const dry = run('--source', realSource);
    assert.equal(dry.code, 0, dry.out);
    assert.match(dry.out, /Would import 7/);
    assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM articles WHERE cover_image_path IS NOT NULL AND title = ANY($1)', [titles])).rows[0].n, 0);

    const first = run('--apply', '--source', realSource);
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, /Imported 7/);
    const rows = (await db.query('SELECT title, cover_image_path, cover_image_alt FROM articles WHERE title = ANY($1)', [titles])).rows;
    assert.equal(rows.length, 6);
    for (const r of rows) {
      assert.match(r.cover_image_path, /^care-guides\/articles\/guide-[0-9a-f]{24}\.webp$/, r.title);
      assert.ok(r.cover_image_alt.length > 20);
      const meta = await sharp(path.join(storageDir, ...r.cover_image_path.split('/'))).metadata();
      assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 1200, 675]);
    }
    assert.equal(new Set(rows.map((r) => r.cover_image_path)).size, 6, 'one distinct photo per article');
    const hero = (await anon().get('/api/knowledge-hub')).body.hero;
    assert.match(hero.imageUrl, /^\/api\/images\/care-guides\/branding\/guide-[0-9a-f]{24}\.webp$/);
    assert.equal((await anon().get(hero.imageUrl)).status, 200);
    assert.deepEqual(await snapshot(), beforeRows, 'ids, content, status, references and timestamps unchanged');

    const again = run('--apply', '--source', realSource);
    assert.match(again.out, /Imported 0, unchanged 7/);

    // An administrator's own image is never overwritten.
    await db.query('UPDATE articles SET cover_image_path = NULL WHERE title = $1', [titles[0]]);
    await db.query("UPDATE articles SET cover_image_path = 'care-guides/articles/guide-1765000000000-abcdefabcdef.webp' WHERE title = $1", [titles[0]]);
    assert.match(run('--apply', '--source', realSource).out, /KEPT\s+Everyday foods/);
  });
});
