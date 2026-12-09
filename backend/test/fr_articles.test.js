/**
 * Phase 4 Knowledge Hub: FR-17 (browse and find care guides) and FR-20 (manage care guides).
 */
const { describe, test, before } = require('node:test');
const assert = require('node:assert/strict');
const { newUser, adminAgent, anon } = require('./helpers/accounts');
const { ARTICLES } = require('../src/config/seed-articles');

describe('FR-17 / FR-20: Pet Care Knowledge Hub articles', () => {
  const tag = `Art${Date.now()}`;
  let user;
  let admin;
  let articleId;
  let categories;
  const cat = (name) => categories.find((c) => c.name === name).id;

  before(async () => {
    user = await newUser('articleUser');
    admin = await adminAgent();
    const res = await anon().get('/api/article-categories');
    assert.equal(res.status, 200);
    categories = res.body.categories;
  });

  test('categories are public and include the outline topics', () => {
    const names = categories.map((c) => c.name);
    for (const n of ['General Pet Care', 'Nutrition', 'Harmful Foods', 'Hygiene & Grooming', 'Vaccination & Prevention', 'Warning Signs', 'Rescue & Safety']) {
      assert.ok(names.includes(n), n);
    }
  });

  test('FR-17.AC-01 / AC-03: seeded published articles are public, each with a category and reference', async () => {
    const res = await anon().get('/api/articles');
    assert.equal(res.status, 200);
    for (const seeded of ARTICLES) {
      const a = res.body.articles.find((x) => x.title === seeded.title);
      assert.ok(a, `seeded article "${seeded.title}" is public`);
      assert.equal(a.category_name, seeded.category);
      assert.ok(a.reference_title.trim() && /^https:\/\//.test(a.reference_url), 'identifiable reference');
    }
    const species = new Set(res.body.articles.map((a) => a.animal_type));
    for (const s of ['Cat', 'Bird', 'Rabbit', 'General']) assert.ok(species.has(s), `covers ${s}`);
  });

  test('FR-20.AC-03: anonymous and ordinary users cannot manage articles', async () => {
    assert.equal((await anon().get('/api/admin/articles')).status, 401);
    assert.equal((await user.agent.get('/api/admin/articles')).status, 403);
    assert.equal((await user.agent.post('/api/admin/articles').send({ title: 'x' })).status, 403);
    const any = (await anon().get('/api/articles')).body.articles[0];
    assert.equal((await user.agent.patch(`/api/admin/articles/${any.id}`).send({ title: 'Hacked' })).status, 403);
    assert.equal((await user.agent.patch(`/api/admin/articles/${any.id}/unpublish`)).status, 403);
    assert.equal((await user.agent.patch(`/api/admin/articles/${any.id}/publish`)).status, 403);
    assert.equal((await user.agent.delete(`/api/admin/articles/${any.id}`)).status, 403);
    assert.equal((await anon().delete(`/api/admin/articles/${any.id}`)).status, 401);
    assert.equal((await anon().get(`/api/articles/${any.id}`)).body.article.title, any.title, 'unchanged');
  });

  test('FR-17.AC-02: a new article starts as a private draft', async () => {
    assert.equal((await admin.post('/api/admin/articles').send({ title: '   ' })).status, 400, 'title required');
    const res = await admin.post('/api/admin/articles').send({ title: `${tag} Bathing your dog`, animal_type: 'Dog', category_id: cat('Hygiene & Grooming') });
    assert.equal(res.status, 201);
    assert.equal(res.body.article.status, 'DRAFT');
    articleId = res.body.article.id;

    assert.equal((await anon().get(`/api/articles/${articleId}`)).status, 404);
    assert.deepEqual((await anon().get(`/api/articles?search=${tag}`)).body.articles, []);
    assert.ok((await admin.get('/api/admin/articles')).body.articles.some((a) => a.id === articleId), 'admin sees draft');
  });

  test('FR-20.AC-01: incomplete articles (missing or whitespace-only fields) cannot be published', async () => {
    let res = await admin.patch(`/api/admin/articles/${articleId}/publish`);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /content/);
    assert.match(res.body.error, /reference/);

    await admin.patch(`/api/admin/articles/${articleId}`).send({ content: '   ', reference_title: 'RSPCA', reference_url: 'https://www.rspca.org.uk/' });
    res = await admin.patch(`/api/admin/articles/${articleId}/publish`);
    assert.equal(res.status, 400, 'whitespace-only content rejected');
    assert.equal((await anon().get(`/api/articles/${articleId}`)).status, 404, 'still private');

    assert.equal((await admin.patch(`/api/admin/articles/${articleId}`).send({ reference_url: 'not a url' })).status, 400);
    assert.equal((await admin.patch(`/api/admin/articles/${articleId}`).send({ animal_type: 'Dragon' })).status, 400);
    assert.equal((await admin.patch(`/api/admin/articles/${articleId}`).send({ category_id: '00000000-0000-0000-0000-000000000000' })).status, 400, 'unknown category');
    assert.equal((await admin.patch(`/api/admin/articles/${articleId}`).send({ category_id: 'nope' })).status, 400);
  });

  test('FR-20.AC-01 / FR-17.AC-01: a complete article can be published; it is then public and filterable', async () => {
    const content = 'Use lukewarm water.\n\nRinse thoroughly. <script>alert(1)</script>';
    await admin.patch(`/api/admin/articles/${articleId}`).send({ content });
    const pub = await admin.patch(`/api/admin/articles/${articleId}/publish`);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.article.status, 'PUBLISHED');

    const detail = await anon().get(`/api/articles/${articleId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.article.content, content, 'stored verbatim as text; the UI renders it as text');
    assert.equal(detail.body.article.category_name, 'Hygiene & Grooming');
    assert.equal(detail.body.article.status, undefined, 'no admin fields in public payload');
    assert.equal(detail.body.article.author_id, undefined);

    const ids = async (q) => (await anon().get(`/api/articles?${q}`)).body.articles.map((a) => a.id);
    assert.ok((await ids(`search=${tag}`)).includes(articleId), 'title search');
    assert.ok((await ids(`search=${tag}&animal_type=Dog&category_id=${cat('Hygiene & Grooming')}`)).includes(articleId), 'combined filters');
    assert.ok(!(await ids(`search=${tag}&animal_type=Cat`)).includes(articleId), 'species filter excludes');
    assert.ok(!(await ids(`search=${tag}&category_id=${cat('Nutrition')}`)).includes(articleId), 'category filter excludes');
    assert.deepEqual(await ids(`search=zzzz-no-such-article-${tag}`), [], 'no-match search is empty');
    const bad = await anon().get('/api/articles?category_id=not-a-category');
    assert.equal(bad.status, 200, 'malformed category filter gives an empty list, not an error');
    assert.deepEqual(bad.body.articles, []);

    const counted = (await anon().get('/api/article-categories')).body.categories.find((c) => c.name === 'Hygiene & Grooming');
    assert.ok(counted.article_count >= 2, 'category count includes published articles');
  });

  test('FR-20.AC-02: edits to a published article persist; it must stay complete', async () => {
    const res = await admin.patch(`/api/admin/articles/${articleId}`).send({ title: `${tag} Bathing your dog safely` });
    assert.equal(res.status, 200);
    assert.equal((await anon().get(`/api/articles/${articleId}`)).body.article.title, `${tag} Bathing your dog safely`);
    const blank = await admin.patch(`/api/admin/articles/${articleId}`).send({ reference_url: '  ' });
    assert.equal(blank.status, 400, 'cannot remove the reference from a published article');
    assert.equal((await admin.patch(`/api/admin/articles/${articleId}`).send({ category_id: null })).status, 400, 'cannot remove the category');
    assert.ok((await anon().get(`/api/articles/${articleId}`)).body.article.reference_url.startsWith('https://'));
  });

  test('FR-20.AC-02: unpublishing removes public access immediately', async () => {
    const res = await admin.patch(`/api/admin/articles/${articleId}/unpublish`);
    assert.equal(res.status, 200);
    assert.equal(res.body.article.status, 'DRAFT');
    assert.equal((await anon().get(`/api/articles/${articleId}`)).status, 404);
    assert.ok(!(await anon().get(`/api/articles?search=${tag}`)).body.articles.some((a) => a.id === articleId));
  });

  test('FR-20: deleting removes the article', async () => {
    assert.equal((await admin.delete(`/api/admin/articles/${articleId}`)).status, 200);
    assert.equal((await admin.get(`/api/admin/articles/${articleId}`)).status, 404);
    assert.equal((await admin.delete(`/api/admin/articles/${articleId}`)).status, 404);
    assert.equal((await anon().get('/api/articles/not-a-uuid')).status, 404);
  });
});
