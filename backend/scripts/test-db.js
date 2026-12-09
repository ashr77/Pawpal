#!/usr/bin/env node
/**
 * Throwaway PostgreSQL for automated tests.
 *
 *   node scripts/test-db.js up       start container "pawpal-test-db" (data in tmpfs, port 127.0.0.1:5434)
 *   node scripts/test-db.js prepare  run all migrations + seed on the TEST database
 *   node scripts/test-db.js down     stop and remove the container (all test data is discarded)
 *
 * Every command loads backend/.env.test through test/setup/test-env.js, so the
 * fail-closed guard runs first: it refuses anything that is not a local "*test*" database.
 */
const { execFileSync, spawnSync } = require('child_process');
const path = require('path');

require('../test/setup/test-env');

const NAME = 'pawpal-test-db';
const IMAGE = 'postgres:16-alpine';
const backendDir = path.join(__dirname, '..');

function docker(args, opts = {}) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
}

function containerState() {
  try {
    return docker(['inspect', '-f', '{{.State.Running}}', NAME]);
  } catch {
    return 'missing';
  }
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function up() {
  const url = new URL(process.env.DATABASE_URL);
  const state = containerState();
  if (state === 'missing') {
    docker([
      'run', '-d', '--name', NAME,
      '-e', `POSTGRES_USER=${decodeURIComponent(url.username)}`,
      '-e', `POSTGRES_PASSWORD=${decodeURIComponent(url.password)}`,
      '-e', `POSTGRES_DB=${url.pathname.slice(1)}`,
      '-p', `127.0.0.1:${url.port}:5432`,
      '--tmpfs', '/var/lib/postgresql/data',
      IMAGE,
    ]);
  } else if (state === 'false') {
    docker(['start', NAME]);
  }
  for (let i = 0; i < 60; i++) {
    try {
      docker(['exec', NAME, 'pg_isready', '-U', decodeURIComponent(url.username), '-d', url.pathname.slice(1)]);
      // pg_isready can succeed during the init restart; confirm with a real query.
      docker(['exec', NAME, 'psql', '-U', decodeURIComponent(url.username), '-d', url.pathname.slice(1), '-c', 'SELECT 1']);
      console.log(`[test-db] ${NAME} ready on 127.0.0.1:${url.port}`);
      return;
    } catch {
      sleep(1000);
    }
  }
  throw new Error('[test-db] database did not become ready in 60 s');
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: backendDir, stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`[test-db] ${cmd} ${args.join(' ')} failed`);
}

function prepare() {
  run('npx', ['node-pg-migrate', '-m', '../database/migrations', 'up']);
  run('node', ['src/config/seed.js']);
}

function down() {
  if (containerState() !== 'missing') docker(['rm', '-f', NAME]);
  console.log(`[test-db] ${NAME} removed`);
}

const cmd = process.argv[2];
const actions = { up, prepare, down };
if (!actions[cmd]) {
  console.error('Usage: node scripts/test-db.js <up|prepare|down>');
  process.exit(1);
}
try {
  actions[cmd]();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
