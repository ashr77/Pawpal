/**
 * Test accounts for the FR acceptance suites (isolated test DB only):
 *   anonymous visitor, ordinary users A and B (fresh per suite), administrator (seeded).
 */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const app = require('../../src/app');

const PASSWORD = 'Password123!';

function uniqueEmail(label) {
  return `fr-${label}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@pawpal.test`;
}

/** Registers a new ordinary user; the returned agent is already logged in. */
async function newUser(label, extra = {}) {
  const agent = request.agent(app);
  const email = uniqueEmail(label);
  const res = await agent.post('/api/auth/register').send({ name: `FR ${label}`, email, password: PASSWORD, ...extra });
  assert.equal(res.status, 201, `register ${label}: ${JSON.stringify(res.body)}`);
  return { agent, email, user: res.body.user };
}

async function adminAgent() {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: 'admin@pawpal.com', password: 'Admin123!' });
  assert.equal(res.status, 200, 'seeded admin login');
  assert.equal(res.body.user.role, 'ADMIN');
  return agent;
}

const anon = () => request(app);

/** A valid report payload; `marker` makes the report findable via keyword search. */
function reportPayload(marker, overrides = {}) {
  return {
    report_type: 'Injured',
    animal_type: 'Cat',
    location: `Dhanmondi ${marker}`,
    description: `Injured cat needs help ${marker}`,
    animal_condition: 'Limping',
    contact_information: '01700000000',
    urgency: 'Normal',
    ...overrides,
  };
}

module.exports = { app, PASSWORD, uniqueEmail, newUser, adminAgent, anon, reportPayload };
