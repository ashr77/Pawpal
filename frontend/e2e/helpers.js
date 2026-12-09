import { expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

export const PASSWORD = 'Password123!';
export const ADMIN = { email: 'admin@pawpal.com', password: 'Admin123!' };

const EVIDENCE_DIR = path.resolve(import.meta.dirname, '../../docs/evidence/fr/e2e');

export function unique(label) {
  return `${label}${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

/** Saves a screenshot as test evidence: docs/evidence/fr/e2e/<project>/<name>.png */
export async function evidence(page, testInfo, name) {
  const dir = path.join(EVIDENCE_DIR, testInfo.project.name);
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
}

/** Registers through the UI; the app logs the new user in and opens the rescue feed. */
export async function registerUI(page, label) {
  const email = `${unique(`e2e-${label}-`)}@pawpal.test`.toLowerCase();
  await page.goto('/register');
  await page.getByLabel('Full Name *').fill(`E2E ${label}`);
  await page.getByLabel('Email Address *').fill(email);
  await page.getByLabel('Password *').fill(PASSWORD);
  await page.locator('form').getByRole('button', { name: 'Register', exact: true }).click();
  await expect(page).toHaveURL(/\/reports$/);
  return email;
}

export async function loginUI(page, email, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email Address', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.locator('form').getByRole('button', { name: 'Log In', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

export async function logoutUI(page) {
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }));
  await page.goto('/');
}

/** Accept every confirm()/prompt() dialog in this page (moderation and delete confirmations). */
export function autoAcceptDialogs(page, promptText = '') {
  page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept(promptText) : d.accept()));
}

/** Creates a rescue report through the UI form and returns its id. */
export async function createReportUI(page, { location, description, urgency = 'Normal', reportType = 'Injured', contact = '01711000000' }) {
  await page.goto('/reports/new');
  await page.getByLabel('Report Type *').selectOption(reportType);
  await page.getByLabel(/Urgency Level/).selectOption(urgency);
  await page.getByLabel('Exact Location / Landmarks *').fill(location);
  await page.getByLabel('Observed Physical Condition *').fill('Limping, scared');
  await page.getByLabel('Detailed Description *').fill(description);
  await page.getByLabel('Contact Info for Coordination *').fill(contact);
  await page.getByRole('button', { name: 'Publish Report' }).click();
  await expect(page).toHaveURL(/\/reports\/[0-9a-f-]{36}$/);
  return page.url().split('/').pop();
}
