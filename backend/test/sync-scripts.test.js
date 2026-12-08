const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');
const { run, parseExpect, REPLACE_TABLES } = require('../scripts/copy-local-to-supabase');

/**
 * Final-sync safety rails that need no database (refusals happen before connecting).
 * The full --replace behaviour (TRUNCATE + copy + rollback on failure) is exercised
 * against throwaway databases, see docs/SUPABASE.md.
 */
describe('Final sync safety rails', () => {
  const FULL = 'users:12,clinics:6,rescue_reports:19,rescue_updates:59,help_offers:11,pets:2,pet_health_records:5,session:0';

  test('--expect must list all 8 tables with whole-number counts', () => {
    assert.deepEqual(Object.keys(parseExpect(FULL)).sort(), [...REPLACE_TABLES].sort());
    assert.equal(parseExpect(FULL).rescue_updates, 59);
    assert.throws(() => parseExpect(true), /requires --expect/);
    assert.throws(() => parseExpect('users:12'), /missing: clinics/);
    assert.throws(() => parseExpect(FULL.replace('pets:2', 'pets:two')), /Invalid --expect entry/);
    assert.throws(() => parseExpect(`${FULL},pgmigrations:4`), /Invalid --expect entry/);
  });

  test('copy refuses a local target, the same database, or --replace without --expect', async () => {
    const remote = 'postgresql://u:p@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres';
    const local = 'postgresql://u:p@localhost:5433/pawpal_dev';
    await assert.rejects(run({ sourceUrl: remote, targetUrl: local, log: () => {} }), /Refusing to write into a local database/);
    await assert.rejects(run({ sourceUrl: local, targetUrl: local, log: () => {} }), /same database/);
    await assert.rejects(run({ sourceUrl: local, targetUrl: remote, replace: true, log: () => {} }), /requires --expect/);
  });

  test('user import rejects unknown options (no password-hash sync exists)', () => {
    const script = path.join(__dirname, '../scripts/import-users-to-supabase-auth.js');
    const res = spawnSync(process.execPath, [script, '--all', '--sync-changed-hashes'], { encoding: 'utf8' });
    assert.equal(res.status, 1);
    assert.match(res.stderr, /Unknown option\(s\): --sync-changed-hashes/);
  });
});
