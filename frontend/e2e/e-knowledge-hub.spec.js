// Scenario E - Knowledge Hub (FR-17, FR-20): draft -> hidden from public -> invalid publish fails
// -> complete -> publish -> public search & read -> edit -> unpublish -> public access removed.
import { test, expect } from '@playwright/test';
import { loginUI, unique, evidence, autoAcceptDialogs, ADMIN } from './helpers';

const BASE = { baseURL: 'http://localhost:5175' };

test('Scenario E: admin article workflow and public Care Guides', async ({ page, browser }, testInfo) => {
  const title = unique('Keeping cats cool ');
  autoAcceptDialogs(page);
  await loginUI(page, ADMIN.email, ADMIN.password);
  await page.goto('/admin?tab=articles');
  await page.getByRole('button', { name: '+ New guide' }).click();
  await page.getByLabel('Title *').fill(title);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();

  // FR-17.AC-02: drafts are not public
  const anonCtx = await browser.newContext(BASE);
  const anon = await anonCtx.newPage();
  await anon.goto(`/guides?search=${encodeURIComponent(title)}`);
  await expect(anon.getByText('No guides match your search.')).toBeVisible();

  // FR-20.AC-01: publishing an incomplete guide fails (UI check + server check)
  const row = () => page.getByRole('row', { name: new RegExp(title) });
  await row().getByRole('button', { name: /^Publish/ }).click();
  await expect(page.getByText(/cannot be published without/)).toBeVisible();
  await row().getByRole('button', { name: /^Edit/ }).click();
  await page.getByRole('button', { name: 'Save & publish' }).click();
  await expect(page.getByText(/Cannot publish yet/)).toBeVisible();

  // Complete it and publish
  await page.getByLabel('Category').selectOption({ label: 'General Pet Care' });
  await page.getByLabel('Animal type').selectOption('Cat');
  await page.getByLabel('Content').fill('Keep fresh water available.\n\nProvide a shaded, cool resting place.');
  await page.getByLabel('Reference title').fill('General Cat Care (ASPCA)');
  await page.getByLabel('Reference link').fill('https://www.aspca.org/pet-care/cat-care/general-cat-care');
  await evidence(page, testInfo, 'E1-article-editor');
  await page.getByRole('button', { name: 'Save & publish' }).click();
  await expect(page.getByText(/Article published/)).toBeVisible();

  // FR-17.AC-01 / AC-03: public search, filter, read; reference + educational notice
  await anon.goto('/guides');
  await anon.getByLabel('Search by title').fill(title);
  await anon.getByLabel('Animal').selectOption('Cat');
  await anon.getByRole('link', { name: title }).click();
  await expect(anon.getByRole('heading', { name: title })).toBeVisible();
  await expect(anon.getByText('Provide a shaded, cool resting place.')).toBeVisible();
  await expect(anon.getByRole('link', { name: 'General Cat Care (ASPCA)' })).toHaveAttribute('href', /aspca\.org/);
  const articleUrl = anon.url();
  await evidence(anon, testInfo, 'E2-public-article');

  // FR-20.AC-02: edit persists publicly
  await row().getByRole('button', { name: /^Edit/ }).click();
  await page.getByLabel('Title *').fill(`${title} in summer`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Guide saved.')).toBeVisible();
  await anon.reload();
  await expect(anon.getByRole('heading', { name: `${title} in summer` })).toBeVisible();

  // Unpublish -> public access removed immediately
  await page.getByRole('row', { name: new RegExp(`${title} in summer`) }).getByRole('button', { name: /^Unpublish/ }).click();
  await expect(page.getByText(/Article unpublished/)).toBeVisible();
  await anon.goto(articleUrl);
  await expect(anon.getByText('This guide is not available.')).toBeVisible();
  await evidence(anon, testInfo, 'E3-unpublished-not-available');

  // Clean up: delete the draft
  await page.getByRole('row', { name: new RegExp(`${title} in summer`) }).getByRole('button', { name: /^Delete/ }).click();
  await expect(page.getByText(/was deleted/)).toBeVisible();
  await anonCtx.close();
});
