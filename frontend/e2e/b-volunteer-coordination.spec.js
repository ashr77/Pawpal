// Scenario B - Volunteer coordination (FR-10, FR-11):
// User A reports -> User B offers help with an optional contact number -> reporter sees it ->
// voluntary contact sharing verified -> unrelated users cannot see private offer details.
import { test, expect } from '@playwright/test';
import { registerUI, createReportUI, unique, evidence } from './helpers';

const BASE = { baseURL: 'http://localhost:5175' };

test('Scenario B: volunteer offers with voluntary contact sharing', async ({ page, browser }, testInfo) => {
  const marker = unique('VolB');
  await registerUI(page, 'reporterB');
  const id = await createReportUI(page, { location: `Uttara ${marker}`, description: `Stray dog with a cut leg ${marker}`, urgency: 'Urgent' });

  // Volunteer 1 shares a contact number
  const v1Ctx = await browser.newContext(BASE);
  const v1 = await v1Ctx.newPage();
  await registerUI(v1, 'volB1');
  await v1.goto(`/reports/${id}`);
  await v1.getByRole('button', { name: /I Can Help/ }).click();
  const dialog = v1.getByRole('dialog');
  await expect(dialog.getByText(/voluntary/)).toBeVisible();
  await dialog.getByRole('radio', { name: /Transportation/ }).click();
  await dialog.getByLabel('Message to Reporter *').fill('I have a CNG and can take the dog to a vet today.');
  await dialog.getByLabel('Contact Number (Optional)').fill('01712-345678');
  await evidence(v1, testInfo, 'B1-offer-form');
  await dialog.getByRole('button', { name: 'Send Help Offer' }).click();
  await expect(v1.getByText(/Assistance offer submitted successfully/)).toBeVisible();

  // Volunteer 2 does not share a number
  const v2Ctx = await browser.newContext(BASE);
  const v2 = await v2Ctx.newPage();
  await registerUI(v2, 'volB2');
  await v2.goto(`/reports/${id}`);
  await v2.getByRole('button', { name: /I Can Help/ }).click();
  await v2.getByRole('dialog').getByRole('radio', { name: /Temporary Shelter/ }).click();
  await v2.getByRole('dialog').getByLabel('Message to Reporter *').fill('I can foster for a few days.');
  await v2.getByRole('dialog').getByRole('button', { name: 'Send Help Offer' }).click();
  await expect(v2.getByText(/Assistance offer submitted successfully/)).toBeVisible();

  // FR-11.AC-01 / AC-03: reporter sees both messages; only the shared number appears
  await page.reload();
  await expect(page.getByText(/Received Volunteer Assistance Offers \(2\)/)).toBeVisible();
  await expect(page.getByText('I have a CNG and can take the dog to a vet today.')).toBeVisible();
  await expect(page.getByRole('link', { name: /01712-345678/ })).toBeVisible();
  await expect(page.getByText('No contact number shared')).toHaveCount(1);
  const offersPanel = page.locator('.card', { hasText: 'Received Volunteer Assistance Offers' });
  await expect(offersPanel.getByText(/@pawpal\.test/)).toHaveCount(0); // no volunteer emails in the offers panel
  await evidence(page, testInfo, 'B2-reporter-offers-panel');

  // FR-11.AC-02: an unrelated user (and a volunteer) cannot read the private offer list
  const outCtx = await browser.newContext(BASE);
  const outsider = await outCtx.newPage();
  await registerUI(outsider, 'outB');
  await outsider.goto(`/reports/${id}`);
  await expect(outsider.getByText(/Received Volunteer Assistance Offers/)).toHaveCount(0);
  expect((await outsider.request.get(`/api/reports/${id}/offers`)).status()).toBe(403);
  expect((await v1.request.get(`/api/reports/${id}/offers`)).status()).toBe(403);
  const anonCtx = await browser.newContext(BASE);
  expect((await anonCtx.request.get(`/api/reports/${id}/offers`)).status()).toBe(401);

  // FR-10.AC-03: a visitor must sign in to offer help
  const anon = await anonCtx.newPage();
  await anon.goto(`/reports/${id}`);
  await expect(anon.getByRole('link', { name: 'Log in to Offer Help' })).toBeVisible();

  for (const c of [v1Ctx, v2Ctx, outCtx, anonCtx]) await c.close();
});
