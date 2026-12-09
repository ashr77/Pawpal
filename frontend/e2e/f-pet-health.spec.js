// Scenario F - Pet health tracking (FR-14, FR-15, FR-16).
// Reminder dates are relative to "today" in Asia/Dhaka, the same calendar the backend uses.
import { test, expect } from '@playwright/test';
import { registerUI, loginUI, logoutUI, evidence, autoAcceptDialogs } from './helpers';

const dhakaToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const plus = (iso, days) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

async function createPet(page, { name, type, dob }) {
  await page.goto('/pets/new');
  await page.getByLabel(/Pet Name/).fill(name);
  await page.getByLabel(/Animal Type/).selectOption(type);
  if (dob) await page.getByLabel(/Date of Birth/).fill(dob);
  await page.getByRole('button', { name: 'Save Pet Profile' }).click();
  await expect(page).toHaveURL(/\/pets\/[0-9a-f-]{36}$/);
  return page.url().split('/').pop();
}

async function addRecord(page, { category, item, given, due }) {
  await page.getByRole('button', { name: /Log Health Record/ }).click();
  await page.getByLabel(/Record Category/).selectOption(category);
  await page.getByLabel(/Item \/ Treatment Name/).fill(item);
  await page.getByLabel(/Administered Date/).fill(given);
  if (due) await page.getByLabel(/Next Due Date/).fill(due);
  await page.getByRole('button', { name: 'Save Record' }).click();
  await expect(page.getByRole('cell', { name: item, exact: true })).toBeVisible();
}

test('Scenario F: two pets, three record types, reminders, persistence', async ({ page }, testInfo) => {
  autoAcceptDialogs(page);
  const t = dhakaToday();
  const email = await registerUI(page, 'ownerF');

  const milo = await createPet(page, { name: 'Milo', type: 'Cat', dob: '2024-02-29' });
  await expect(page.getByText('2024-02-29')).toBeVisible(); // no one-day shift
  await addRecord(page, { category: 'Vaccination', item: 'Rabies booster', given: plus(t, -365), due: t });
  await addRecord(page, { category: 'Medication', item: 'Antibiotic course', given: plus(t, -10), due: plus(t, -1) });

  const bruno = await createPet(page, { name: 'Bruno', type: 'Dog' });
  await addRecord(page, { category: 'Deworming', item: 'Dewormer tablet', given: plus(t, -30), due: plus(t, 3) });
  await addRecord(page, { category: 'Vaccination', item: 'DHPP booster', given: plus(t, -30), due: plus(t, 8) });

  // FR-15.AC-03: an impossible ordering is rejected with a readable message
  await page.getByRole('button', { name: /Log Health Record/ }).click();
  await page.getByLabel(/Item \/ Treatment Name/).fill('Bad dates');
  await page.getByLabel(/Administered Date/).fill(plus(t, -1));
  await page.evaluate(() => document.getElementById('hr-next-due').removeAttribute('min')); // bypass the browser hint
  await page.getByLabel(/Next Due Date/).fill(plus(t, -5));
  await page.getByRole('button', { name: 'Save Record' }).click();
  await expect(page.getByText('Next due date cannot be earlier than the date given')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();

  // FR-15.AC-01: records stay with the correct pet
  await page.goto(`/pets/${milo}`);
  await expect(page.getByRole('cell', { name: 'Rabies booster', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Antibiotic course', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Dewormer tablet', exact: true })).toHaveCount(0);

  // FR-16.AC-01 / AC-02: reminder categories on the dashboard
  await page.goto('/pets');
  await expect(page.getByText(/1 Overdue/)).toBeVisible();
  await expect(page.getByText(/1 Due Today/)).toBeVisible();
  await expect(page.getByText(/1 Upcoming/)).toBeVisible();
  await expect(page.getByText('DHPP booster')).toHaveCount(0); // +8 days is not a reminder yet
  await evidence(page, testInfo, 'F1-reminders');

  // FR-15.AC-02 / FR-16.AC-03: edit and delete update the reminders
  await page.goto(`/pets/${bruno}`);
  await page.getByRole('button', { name: 'Edit record DHPP booster' }).click();
  await page.getByLabel(/Next Due Date/).fill(plus(t, 2));
  await page.getByRole('button', { name: 'Update Record' }).click();
  // Wait until the update is saved and shown before navigating away (avoids cancelling the request).
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(plus(t, 2), { exact: true })).toBeVisible();
  await page.goto(`/pets/${milo}`);
  await page.getByRole('button', { name: 'Delete record Antibiotic course' }).click();
  await expect(page.getByRole('cell', { name: 'Antibiotic course', exact: true })).toHaveCount(0);
  await page.goto('/pets');
  await expect(page.getByText(/d+ Overdue/)).toHaveCount(0); // the widget hides zero counters
  await expect(page.getByText(/2 Upcoming/)).toBeVisible();

  // FR-14.AC-02: everything persists after logout and a new login
  await logoutUI(page);
  await loginUI(page, email);
  await page.goto('/pets');
  await expect(page.getByRole('heading', { name: 'Milo', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bruno', exact: true })).toBeVisible();
  await expect(page.getByText(/1 Due Today/)).toBeVisible();
  await evidence(page, testInfo, 'F2-after-relogin');
});
