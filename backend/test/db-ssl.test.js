const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildSslConfig, isSupabaseHost } = require('../src/config/db');

describe('Database SSL configuration (Supabase Phase 1)', () => {
  test('SSL is off when DATABASE_SSL is unset or false (local Docker default)', () => {
    assert.equal(buildSslConfig({}), undefined);
    assert.equal(buildSslConfig({ DATABASE_SSL: 'false' }), undefined);
  });

  test('DATABASE_SSL=true without a CA encrypts but does not verify', () => {
    assert.deepEqual(buildSslConfig({ DATABASE_SSL: 'true' }), { rejectUnauthorized: false });
    assert.deepEqual(buildSslConfig({ DATABASE_SSL: ' TRUE ' }), { rejectUnauthorized: false });
  });

  test('DATABASE_SSL=true with DATABASE_SSL_CA verifies against that CA', () => {
    const caFile = path.join(os.tmpdir(), `pawpal-test-ca-${process.pid}.crt`);
    fs.writeFileSync(caFile, 'TEST-CA');
    try {
      const ssl = buildSslConfig({ DATABASE_SSL: 'true', DATABASE_SSL_CA: caFile });
      assert.equal(ssl.rejectUnauthorized, true);
      assert.equal(ssl.ca, 'TEST-CA');
    } finally {
      fs.unlinkSync(caFile);
    }
  });

  test('recognises Supabase hosts (used to refuse unencrypted connections)', () => {
    assert.equal(isSupabaseHost('postgresql://u:p@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres'), true);
    assert.equal(isSupabaseHost('postgresql://u:p@db.abcdefghijklmnopqrst.supabase.co:5432/postgres'), true);
    assert.equal(isSupabaseHost('postgresql://u:p@localhost:5433/pawpal_dev'), false);
    assert.equal(isSupabaseHost('not a url'), false);
  });
});
