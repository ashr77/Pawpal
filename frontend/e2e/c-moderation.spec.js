// Scenario C - Report moderation and verification (FR-18, FR-05.AC-03, FR-07.AC-01, outline 2.7).
import { test, expect } from '@playwright/test';
import { registerUI, loginUI, createReportUI, unique, evidence, autoAcceptDialogs, ADMIN } from './helpers';

const BASE = { baseURL: 'http://localhost:5175' };

test('Scenario C: admin verifies, hides and restores a report', async ({ page, browser }, testInfo) => {
  const marker = unique('ModC');
  await registerUI(page, 'reporterC');
  const id = await createReportUI(page, { location: `Banani ${marker}`, description: `Suspicious duplicate post ${marker}` });

  const adminCtx = await browser.newContext(BASE);
  const admin = await adminCtx.newPage();
  autoAcceptDialogs(admin, 'Duplicate of another report');
  await loginUI(admin, ADMIN.email, ADMIN.password);
  await admin.getByRole('link', { name: 'Admin', exact: true }).first().click();
  await expect(admin.getByRole('heading', { name: /Admin Dashboard/ })).toBeVisible();
  await expect(admin.getByText('Total reports')).toBeVisible();
  await evidence(admin, testInfo, 'C1-admin-summary');

  await admin.getByRole('tab', { name: 'Rescue Reports' }).click();
  await admin.getByRole('searchbox', { name: 'Search', exact: true }).fill(marker);
  const row = admin.locator('.card', { hasText: `Banani ${marker}` });
  await expect(row).toHaveCount(1);

  // Verification indicator
  await row.getByRole('button', { name: /Verify/ }).click();
  await expect(admin.getByText('Report marked Verified.')).toBeVisible();

  const anonCtx = await browser.newContext(BASE);
  const anon = await anonCtx.newPage();
  await anon.goto('/reports');
  await anon.getByLabel('Search rescue reports by keyword').fill(marker);
  const card = anon.locator('.card', { hasText: `Banani ${marker}` });
  await expect(card.getByText('Verified', { exact: true })).toBeVisible();

  // FR-18.AC-01: hide -> gone from public feed, search and detail
  await row.getByRole('button', { name: 'Hide' }).click();
  await expect(admin.getByText('Report hidden from public view.')).toBeVisible();
  await expect(row.getByText('Hidden', { exact: true })).toBeVisible();
  await expect(row.getByText(/Duplicate of another report/)).toBeVisible();
  await evidence(admin, testInfo, 'C2-admin-hidden');

  await anon.reload();
  await anon.getByLabel('Search rescue reports by keyword').fill(marker);
  await expect(anon.getByText('No rescue reports match your filters.')).toBeVisible();
  await anon.goto(`/reports/${id}`);
  await expect(anon.getByText('Rescue report not found.')).toBeVisible();
  await evidence(anon, testInfo, 'C3-public-cannot-see-hidden');

  // FR-18.AC-03: admin can still open it; the reporter sees a moderation notice
  await admin.goto(`/reports/${id}`);
  await expect(admin.getByText(/Hidden by a moderator/)).toBeVisible();
  await page.goto(`/reports/${id}`);
  await expect(page.getByText(/Hidden by a moderator/)).toBeVisible();

  // FR-18.AC-02: an ordinary user cannot open the dashboard or call admin APIs
  await page.goto('/admin');
  await expect(page.getByText('Administrator access required')).toBeVisible();
  expect((await page.request.patch(`/api/admin/reports/${id}/restore`)).status()).toBe(403);

  // Restore -> public again
  await admin.goto('/admin?tab=reports');
  await admin.getByRole('searchbox', { name: 'Search', exact: true }).fill(marker);
  await admin.locator('.card', { hasText: `Banani ${marker}` }).getByRole('button', { name: 'Restore' }).click();
  await expect(admin.getByText('Report restored to public view.')).toBeVisible();
  await anon.goto(`/reports/${id}`);
  await expect(anon.getByRole('heading', { name: `Banani ${marker}` })).toBeVisible();

  await adminCtx.close();
  await anonCtx.close();
});
