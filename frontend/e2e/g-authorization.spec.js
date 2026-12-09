// Scenario G - Authorization: ordinary users cannot reach admin functions or another
// account's private pets, health records or help offers (FR-03, FR-11, FR-14, FR-15, FR-18..20).
import { test, expect } from '@playwright/test';
import { registerUI, createReportUI, unique, evidence } from './helpers';

const BASE = { baseURL: 'http://localhost:5175' };

test('Scenario G: cross-user and admin-only protections', async ({ page, browser }, testInfo) => {
  // User A: a pet with a record, and a report with an offer on it
  await registerUI(page, 'ownerG');
  const pet = await (await page.request.post('/api/pets', { data: { name: 'Secret', animal_type: 'Cat' } })).json();
  const petId = pet.pet.id;
  expect((await page.request.post(`/api/pets/${petId}/health-records`, {
    data: { record_category: 'Vaccination', item_name: 'Private vaccine', administered_date: '2026-01-01' },
  })).status()).toBe(201);
  const reportId = await createReportUI(page, { location: unique('Gulshan '), description: 'Authorization test report' });

  // User B
  const bCtx = await browser.newContext(BASE);
  const b = await bCtx.newPage();
  await registerUI(b, 'intruderG');

  // Private pet data
  await b.goto(`/pets/${petId}`);
  await expect(b.getByText(/do not own|forbidden|not found/i).first()).toBeVisible();
  await expect(b.getByText('Private vaccine')).toHaveCount(0);
  expect((await b.request.get(`/api/pets/${petId}`)).status()).toBe(403);
  expect((await b.request.get(`/api/pets/${petId}/health-records`)).status()).toBe(403);
  expect((await b.request.patch(`/api/pets/${petId}`, { data: { name: 'Stolen' } })).status()).toBe(403);
  expect((await b.request.delete(`/api/pets/${petId}`)).status()).toBe(403);
  await evidence(b, testInfo, 'G1-foreign-pet-blocked');

  // Private offers and someone else's report
  expect((await b.request.get(`/api/reports/${reportId}/offers`)).status()).toBe(403);
  expect((await b.request.patch(`/api/reports/${reportId}`, { data: { description: 'Hijacked text' } })).status()).toBe(403);
  expect((await b.request.patch(`/api/reports/${reportId}/status`, { data: { status: 'Resolved' } })).status()).toBe(403);

  // Admin area
  await b.goto('/admin');
  await expect(b.getByText('Administrator access required')).toBeVisible();
  await expect(b.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  for (const [method, url] of [
    ['get', '/api/admin/dashboard'],
    ['get', '/api/admin/reports'],
    ['patch', `/api/admin/reports/${reportId}/hide`],
    ['patch', `/api/admin/reports/${reportId}/verification`],
    ['post', '/api/admin/clinics'],
    ['get', '/api/admin/articles'],
    ['post', '/api/admin/articles'],
  ]) {
    expect((await b.request[method](url, { data: {} })).status(), `${method} ${url}`).toBe(403);
  }
  await evidence(b, testInfo, 'G2-admin-blocked');

  // Anonymous visitor
  const anonCtx = await browser.newContext(BASE);
  const anon = await anonCtx.newPage();
  await anon.goto('/admin');
  await expect(anon).toHaveURL(/\/login$/);
  await anon.goto('/pets');
  await expect(anon).toHaveURL(/\/login$/);
  expect((await anonCtx.request.get('/api/admin/dashboard')).status()).toBe(401);

  await bCtx.close();
  await anonCtx.close();
});
