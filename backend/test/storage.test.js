const { test, describe, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const storage = require('../src/services/storage.service');
const { setSupabaseAdminForTests } = require('../src/config/supabase');
const { createMockSupabase } = require('./helpers/mock-supabase');
const { PNG } = require('./helpers/images');

const USER_ID = '11111111-2222-4333-8444-555555555555';
const pngFile = (overrides = {}) => ({ originalname: 'cat.png', mimetype: 'image/png', buffer: PNG, ...overrides });

describe('Storage service (Supabase Phase 2)', () => {
  const originalDriver = process.env.STORAGE_DRIVER;
  let mock;

  beforeEach(() => {
    mock = createMockSupabase();
    setSupabaseAdminForTests(mock);
  });

  after(() => {
    setSupabaseAdminForTests(null);
    if (originalDriver === undefined) delete process.env.STORAGE_DRIVER;
    else process.env.STORAGE_DRIVER = originalDriver;
  });

  test('local driver (default) writes to backend/uploads and returns the original URL format', async () => {
    delete process.env.STORAGE_DRIVER;
    const result = await storage.saveImage(pngFile(), { userId: USER_ID });
    try {
      assert.match(result.imageUrl, /^\/uploads\/img-\d+-[0-9a-f]{12}\.png$/);
      assert.equal(result.imageUrl, `/uploads/${result.filename}`);
      assert.ok(fs.existsSync(path.join(storage.UPLOAD_DIR, result.filename)));
      assert.equal(mock.calls.upload.length, 0, 'local driver must not call Supabase');
    } finally {
      fs.unlinkSync(path.join(storage.UPLOAD_DIR, result.filename));
    }
  });

  test('supabase driver uploads to "<user>/<file>" without overwriting and returns /api/images URL', async () => {
    process.env.STORAGE_DRIVER = 'supabase';
    const result = await storage.saveImage(pngFile(), { userId: USER_ID });
    assert.match(result.imageUrl, new RegExp(`^/api/images/${USER_ID}/img-\\d+-[0-9a-f]{12}\\.png$`));
    assert.equal(mock.calls.upload.length, 1);
    const call = mock.calls.upload[0];
    assert.equal(call.key, `${USER_ID}/${result.filename}`);
    assert.equal(call.opts.upsert, false);
    assert.equal(call.opts.contentType, 'image/png');
  });

  test('supabase driver takes extension and content type from the real file content', async () => {
    process.env.STORAGE_DRIVER = 'supabase';
    const result = await storage.saveImage(pngFile({ originalname: 'evil.html', mimetype: 'image/jpeg' }), { userId: USER_ID });
    assert.match(result.filename, /\.png$/);
    assert.equal(mock.calls.upload[0].opts.contentType, 'image/png');
    assert.ok(storage.isValidFilename(result.filename));
  });

  test('supabase driver rejects non-image content and invalid uploader ids', async () => {
    process.env.STORAGE_DRIVER = 'supabase';
    await assert.rejects(storage.saveImage(pngFile({ buffer: Buffer.from('<html>not an image</html>') }), { userId: USER_ID }), /Only JPEG/);
    await assert.rejects(storage.saveImage(pngFile(), { userId: '../etc' }), /invalid uploader/);
    assert.equal(mock.calls.upload.length, 0);
  });

  test('unknown STORAGE_DRIVER fails loudly', async () => {
    process.env.STORAGE_DRIVER = 's3';
    await assert.rejects(storage.saveImage(pngFile(), { userId: USER_ID }), /Unknown STORAGE_DRIVER/);
  });

  test('key validation only accepts uuid/legacy owners and generated file names', () => {
    assert.equal(storage.isValidOwner(USER_ID), true);
    assert.equal(storage.isValidOwner('legacy'), true);
    assert.equal(storage.isValidOwner('..'), false);
    assert.equal(storage.isValidFilename('img-1796671407633-da899083ec10.png'), true);
    assert.equal(storage.isValidFilename('img-1-abc.png'), false);
    assert.equal(storage.isValidFilename('../../.env'), false);
    assert.equal(storage.isValidFilename('img-1796671407633-da899083ec10.svg'), false);
  });

  test('ensurePrivateBucket creates a private, size- and type-limited bucket when missing', async () => {
    const result = await storage.ensurePrivateBucket();
    assert.equal(result.created, true);
    const { settings } = mock.calls.createBucket[0];
    assert.equal(settings.public, false);
    assert.equal(settings.fileSizeLimit, 5 * 1024 * 1024);
    assert.deepEqual(settings.allowedMimeTypes, ['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  });

  test('ensurePrivateBucket refuses to use a public bucket', async () => {
    setSupabaseAdminForTests(createMockSupabase({ bucket: { id: 'pawpal-images', public: true } }));
    await assert.rejects(storage.ensurePrivateBucket(), /PUBLIC/);
  });
});
