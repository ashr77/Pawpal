// Scenario A - Rescue lifecycle:
// Register -> Login -> Submit report -> Browse publicly -> Search/filter -> Edit -> Change urgency
// -> Change status -> Resolve -> new offers rejected.
// Covers FR-01, FR-02, FR-04, FR-05, FR-06, FR-07, FR-08, FR-09, FR-10.
import { test, expect } from '@playwright/test';
import { registerUI, loginUI, logoutUI, createReportUI, unique, evidence, autoAcceptDialogs } from './helpers';

test('Scenario A: rescue lifecycle through the UI', async ({ page, browser }, testInfo) => {
  autoAcceptDialogs(page);
  const marker = unique('LifeA');

  // FR-01 / FR-02: register (auto-login), log out, log back in.
  const email = await registerUI(page, 'reporterA');
  await logoutUI(page);
  await page.goto('/reports/new');
  await expect(page).toHaveURL(/\/login$/); // FR-02.AC-03 protected page redirects
  await loginUI(page, email);

  // FR-04: submit a report
  const id = await createReportUI(page, {
    location: `Mirpur 10 ${marker}`,
    description: `Injured kitten near the bus stand ${marker}`,
    urgency: 'Normal',
    reportType: 'Injured',
  });
  await expect(page.getByRole('heading', { name: `Mirpur 10 ${marker}` })).toBeVisible();
  await expect(page.getByText('reporter-selected')).toBeVisible(); // FR-08.AC-01
  await evidence(page, testInfo, 'A1-report-created');

  // FR-05 / FR-07: an anonymous visitor finds it with search and filters
  const anonCtx = await browser.newContext({ baseURL: 'http://localhost:5175' });
  const anon = await anonCtx.newPage();
  await anon.goto('/reports');
  await anon.getByLabel('Search rescue reports by keyword').fill(marker);
  const card = anon.locator('.card', { hasText: `Mirpur 10 ${marker}` });
  await expect(card).toHaveCount(1);
  await expect(card.getByText('Cat • Injured')).toBeVisible();
  await expect(card.getByText('Active', { exact: true })).toBeVisible();
  await anon.getByLabel('Report Type').selectOption('Injured');
  await anon.getByLabel('Status').selectOption('Active');
  await expect(card).toHaveCount(1);
  await anon.getByLabel('Status').selectOption('Resolved');
  await expect(anon.getByText('No rescue reports match your filters.')).toBeVisible(); // FR-07.AC-03
  await anon.getByRole('button', { name: 'Clear Filters' }).click(); // FR-07.AC-02
  await expect(anon.getByLabel('Search rescue reports by keyword')).toHaveValue('');
  await anon.getByLabel('Search rescue reports by keyword').fill(marker);
  await expect(card).toHaveCount(1);
  await card.getByRole('link', { name: /View Case/ }).click();
  await expect(anon).toHaveURL(new RegExp(`/reports/${id}$`)); // FR-05.AC-01 correct link
  await expect(anon.getByText(`Injured kitten near the bus stand ${marker}`)).toBeVisible(); // FR-05.AC-02

  // FR-06 / FR-08: edit description and urgency
  await page.getByRole('link', { name: /Edit Report/ }).click();
  await expect(page.getByRole('heading', { name: /Edit Rescue Report/ })).toBeVisible();
  await expect(page.getByLabel('Detailed Description *')).toHaveValue(`Injured kitten near the bus stand ${marker}`);
  await page.getByLabel('Detailed Description *').fill(`Kitten now sheltered in a shop ${marker}`);
  await page.getByLabel(/Urgency Level/).selectOption('Critical');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Report updated successfully.')).toBeVisible();
  await expect(page.getByText(`Kitten now sheltered in a shop ${marker}`)).toBeVisible();
  await expect(page.locator('.pp-badge', { hasText: 'Critical' }).first()).toBeVisible();
  await evidence(page, testInfo, 'A2-report-edited-critical');

  // FR-09: status changes (confirm dialogs auto-accepted)
  await page.getByRole('button', { name: /In Progress \(Assistance/ }).click();
  await expect(page.getByText('Case status successfully changed to In Progress.')).toBeVisible();
  await page.getByRole('button', { name: /Resolved \(Safe/ }).click();
  await expect(page.getByText('Case status successfully changed to Resolved.')).toBeVisible();

  // FR-06.AC-03: no editing after resolution (UI and direct URL)
  await expect(page.getByRole('link', { name: /Edit Report/ })).toHaveCount(0);
  await page.goto(`/reports/${id}/edit`);
  await expect(page.getByText('Resolved reports can no longer be edited.')).toBeVisible();

  // FR-09.AC-03 / FR-10.AC-02: a volunteer cannot offer help on a resolved case
  await anon.goto('/reports');
  const volCtx = await browser.newContext({ baseURL: 'http://localhost:5175' });
  const vol = await volCtx.newPage();
  await registerUI(vol, 'volA');
  await vol.goto(`/reports/${id}`);
  await expect(vol.getByText('This rescue case has been resolved. Volunteer offers are closed.')).toBeVisible();
  await expect(vol.getByRole('button', { name: /I Can Help/ })).toHaveCount(0);
  const res = await vol.request.post(`/api/reports/${id}/offers`, { data: { help_type: 'Rescue', message: 'Still want to help' } });
  expect(res.status()).toBe(400);
  await evidence(vol, testInfo, 'A3-resolved-offers-closed');

  await anonCtx.close();
  await volCtx.close();
});
