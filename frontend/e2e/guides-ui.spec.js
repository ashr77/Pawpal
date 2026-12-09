// Knowledge Hub UI regression (FR-17 presentation): listing filters/chips, card grid, article
// details (notice, vet help, source, related guides), image fallback and keyboard access.
import { test, expect } from '@playwright/test';
import { evidence } from './helpers';

test('Care Guides listing: topic dropdown with counts, grid, empty state, keyboard', async ({ page }, testInfo) => {
  await page.goto('/guides');
  const topic = page.getByLabel('Topic');
  await expect(topic).toHaveValue('All');
  await expect(topic.locator('option', { hasText: 'All topics (6)' })).toHaveCount(1);
  await expect(topic.locator('option', { hasText: 'Nutrition (2)' })).toHaveCount(1); // counts kept
  // Categories with no published guides are hidden publicly.
  await expect(topic.locator('option', { hasText: 'Rescue & Safety' })).toHaveCount(0);

  const cards = page.locator('.pp-guide-card');
  await expect(cards).toHaveCount(6);
  // The fresh E2E database has no cover photos: every card shows the same flat fallback panel
  // (no image request, no broken image, no emoji decoration). Photo cards: guides-images.spec.js.
  await expect(page.locator('.pp-guide-card img')).toHaveCount(0);
  await expect(page.locator('.pp-guide-card .pp-guide-cover--empty')).toHaveCount(6);
  expect(await cards.first().innerText()).not.toMatch(/\p{Extended_Pictographic}/u);
  await expect(cards.first()).toContainText('Source: ');

  // Category filter: active state + results
  await topic.selectOption({ label: 'Nutrition (2)' });
  await expect(cards).toHaveCount(2);
  await expect(page).toHaveURL(/category=/);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(cards).toHaveCount(6);
  await expect(topic).toHaveValue('All');

  // Empty state
  await page.getByLabel('Search by title').fill('zzzz-nothing');
  await expect(page.getByText('No guides match your search.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(cards).toHaveCount(6);

  // Keyboard: focus a card's title link and open it with Enter
  await cards.first().locator('a.stretched-link').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/guides\/[0-9a-f-]{36}$/);

  if (testInfo.project.name === 'chrome') {
    for (const [width, cols] of [[1366, 3], [768, 2], [360, 1]]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/guides');
      await expect(cards).toHaveCount(6);
      await page.mouse.move(0, 0); // no hover lift (translateY) while measuring
      const tops = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(tops.filter((t) => Math.abs(t - tops[0]) <= 4).length, `${width}px columns`).toBe(cols);
      await evidence(page, testInfo, `guides-list-${width}`);
    }
  }
});

test('Harmful foods article: foods shown as a scannable list with every original sentence', async ({ page, request }) => {
  const all = (await (await request.get('/api/articles')).json()).articles;
  const foods = all.find((a) => a.title.startsWith('Everyday foods'));
  await page.goto(`/guides/${foods.id}`);
  const items = page.locator('.pp-prose__facts > li');
  await expect(items).toHaveCount(6);
  await expect(items.first().locator('strong')).toHaveText('Chocolate, coffee and anything with caffeine');
  // Every fact sentence from the stored article is still on the page (apart from the joining comma).
  const facts = foods.content.split(/\n\s*\n/).filter((p) => /\s(can|have been linked)\s/.test(p)).slice(1);
  const pageText = (await page.locator('.pp-prose').innerText()).replace(/\s+/g, ' ');
  for (const f of facts) expect(pageText).toContain(f.replace(/,\s+can cause/, ' can cause').replace(/\s+/g, ' ').slice(0, 60));
});

test('Care Guide article: header, notice, vet help, source, related guides', async ({ page, request }, testInfo) => {
  const all = (await (await request.get('/api/articles')).json()).articles;
  const current = all.find((a) => a.title.startsWith('When should my cat'));
  await page.goto(`/guides/${current.id}`);

  await expect(page.getByRole('heading', { level: 1, name: current.title })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link', { name: 'Care Guides' })).toBeVisible();
  await expect(page.getByText(/For general education only/)).toHaveCount(0); // notice removed by request
  await expect(page.getByText(/min read/)).toBeVisible();

  // Readable structure: bold introductory labels and lists, original wording intact
  await expect(page.locator('.pp-prose strong', { hasText: 'Routine care:' })).toBeVisible();
  await expect(page.locator('.pp-prose li', { hasText: 'vomiting' })).toBeVisible();
  // Only one Find a Vet action in the article (in the veterinary callout)
  await expect(page.locator('.pp-article').getByRole('link', { name: /Find a Vet/ })).toHaveCount(1);

  // Source and reference (unchanged reference data)
  const ref = page.getByRole('link', { name: current.reference_title });
  await expect(ref).toHaveAttribute('href', current.reference_url);
  await expect(ref).toHaveAttribute('target', '_blank');
  await expect(ref).toHaveAttribute('rel', /noopener/);

  // Related guides: up to 3, published only, never the current article, no duplicates
  const related = page.getByRole('region', { name: 'Related care guides' }).locator('.pp-guide-mini');
  const n = await related.count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(3);
  const hrefs = await related.locator('a.stretched-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(new Set(hrefs).size).toBe(hrefs.length);
  expect(hrefs).not.toContain(`/guides/${current.id}`);
  const publishedIds = new Set(all.map((a) => `/guides/${a.id}`));
  for (const h of hrefs) expect(publishedIds.has(h)).toBe(true);

  // No hero image without a configured photo, and no broken images anywhere
  await expect(page.locator('.pp-guide-cover--hero')).toHaveCount(0);
  expect(await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length)).toBe(0);
  await evidence(page, testInfo, 'guides-article-1366');

  // Navigation: related card, then Find a Vet
  await related.first().locator('a.stretched-link').click();
  await expect(page).toHaveURL(new RegExp(hrefs[0]));
  await page.getByRole('region', { name: 'Need help from a professional?' }).getByRole('link', { name: /Find a Vet/ }).click();
  await expect(page).toHaveURL(/\/clinics$/);

  if (testInfo.project.name === 'chrome') {
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto(`/guides/${current.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await evidence(page, testInfo, 'guides-article-360');
  }
});
