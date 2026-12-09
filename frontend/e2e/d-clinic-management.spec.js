// Scenario D - Clinic management (FR-19, FR-12, FR-13).
import { test, expect } from '@playwright/test';
import { loginUI, unique, evidence, autoAcceptDialogs, ADMIN } from './helpers';

const BASE = { baseURL: 'http://localhost:5175' };

test('Scenario D: admin adds, edits and deletes a clinic; the public directory follows', async ({ page, browser }, testInfo) => {
  const name = `${unique('Paws Care ')} Clinic`;
  const area = unique('Mohammadpur');
  autoAcceptDialogs(page);
  await loginUI(page, ADMIN.email, ADMIN.password);
  await page.goto('/admin?tab=clinics');
  await page.getByRole('button', { name: '+ Add clinic' }).click();
  await page.getByLabel('Clinic name *').fill(name);
  await page.getByLabel('Contact phone *').fill('01710000000');
  await page.getByLabel('Address *').fill('House 5, Road 2, Mohammadpur, Dhaka');
  await page.getByLabel('Area *').fill(area);
  await page.getByLabel(/Available services/).fill('Vaccinations, Deworming, General Consultation');
  await evidence(page, testInfo, 'D1-add-clinic-form');
  await page.getByRole('button', { name: 'Add clinic' }).click();
  await expect(page.getByText('Clinic added to the directory.')).toBeVisible();

  // FR-12: visitor finds it (no login), by name and by area
  const anonCtx = await browser.newContext(BASE);
  const anon = await anonCtx.newPage();
  await anon.goto('/clinics');
  await anon.getByLabel('Filter clinics by area').selectOption(area);
  await expect(anon.getByText(name)).toBeVisible();
  await anon.getByLabel('Search clinics by name or service').fill(name);
  await anon.getByLabel('Search clinics by name or service').press('Enter');
  await expect(anon.getByText(name)).toBeVisible();
  await anon.getByText(name).first().click();
  await expect(anon.getByRole('heading', { name })).toBeVisible();
  // FR-13.AC-02: optional fields shown as Not available
  await expect(anon.getByText('Not available')).toHaveCount(2);
  await evidence(anon, testInfo, 'D2-public-clinic-details');

  // FR-19.AC-01: edit -> public details updated
  await page.getByRole('row', { name: new RegExp(name) }).getByRole('button', { name: /Edit/ }).click();
  await page.getByLabel(/Opening hours/).fill('9:00 AM - 8:00 PM');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Clinic details updated.')).toBeVisible();
  await anon.reload();
  await expect(anon.getByText('9:00 AM - 8:00 PM')).toBeVisible();
  await expect(anon.getByText('Not available')).toHaveCount(1);

  // FR-19.AC-02: delete -> gone from public results
  await page.getByRole('row', { name: new RegExp(name) }).getByRole('button', { name: /Delete/ }).click();
  await expect(page.getByText(/was removed from the directory/)).toBeVisible();
  await anon.goto('/clinics');
  await anon.getByLabel('Search clinics by name or service').fill(name);
  await anon.getByLabel('Search clinics by name or service').press('Enter');
  await expect(anon.getByText('No veterinary clinics match your criteria')).toBeVisible(); // FR-12.AC-03
  await evidence(anon, testInfo, 'D3-deleted-clinic-gone');

  await anonCtx.close();
});
