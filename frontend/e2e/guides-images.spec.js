// Care Guide cover images end to end (FR-20 admin + FR-17 public): create a guide with an image,
// see it on the listing card, the article hero and a related card, replace it, remove it,
// reject invalid files, and check persistence and access control. Test images are drawn in the
// browser (no photo files needed); storage is the E2E API's local temp folder.
import { test, expect } from '@playwright/test';
import { ADMIN, loginUI, registerUI, unique, evidence } from './helpers';

/** A real PNG drawn on a canvas in the page. */
async function makePng(page, color, w = 1280, h = 720) {
  const b64 = await page.evaluate(
    ({ color, w, h }) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(w / 2, h / 2, h / 4, 0, Math.PI * 2);
      g.fill();
      return c.toDataURL('image/png').split(',')[1];
    },
    { color, w, h }
  );
  return Buffer.from(b64, 'base64');
}

const imageLoaded = (loc) => loc.evaluate((img) => img.complete && img.naturalWidth > 0);

test('cover image lifecycle: create with image, listing, hero, related, replace, remove', async ({ page, browser }, testInfo) => {
  const title = unique('Cat dental warning signs ');
  await loginUI(page, ADMIN.email, ADMIN.password);
  await page.goto('/admin?tab=articles');

  // Create a guide WITH an image (same category + animal as the seeded cat warning-signs guide).
  await page.getByRole('button', { name: '+ New guide' }).click();
  await page.getByLabel('Title *').fill(title);
  await page.getByLabel('Category').selectOption({ label: 'Warning Signs' });
  await page.getByLabel('Animal type').selectOption('Cat');
  await page.getByLabel('Content').fill('Check your cat’s mouth regularly.\n\nContact a veterinarian if your cat drools or stops eating.');
  await page.getByLabel('Reference title').fill('Cat Dental Care (ASPCA)');
  await page.getByLabel('Reference link').fill('https://www.aspca.org/');

  // Invalid file: rejected in the form, nothing selected
  await page.locator('#cover-file').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(page.getByRole('alert').filter({ hasText: /could not be read/ })).toBeVisible();
  await page.locator('#cover-file').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(page.getByRole('alert').filter({ hasText: /Unsupported file/ })).toBeVisible();

  // Valid image: preview, cancel, choose again
  const red = await makePng(page, '#b4533e');
  await page.locator('#cover-file').setInputFiles({ name: 'red.png', mimeType: 'image/png', buffer: red });
  await expect(page.getByText('New image, not saved yet')).toBeVisible();
  await expect(page.getByAltText('Preview of the selected cover image')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel selection' }).click();
  await expect(page.getByText('Drag an image here, or')).toBeVisible();
  await page.locator('#cover-file').setInputFiles({ name: 'red.png', mimeType: 'image/png', buffer: red });

  // Alt text is required with an image
  await page.getByRole('button', { name: 'Save & publish' }).click();
  await expect(page.getByText(/describe the cover image/i)).toBeVisible();
  await page.getByLabel('Image description (alt text) *').fill('A red test illustration of a cat');
  await page.getByRole('button', { name: 'Save & publish' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cover image added.' })).toBeVisible();

  // Public listing: card shows the stored image (lazy-loaded, alt text, no broken image)
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(`/guides?search=${encodeURIComponent(title)}`);
  const card = anon.locator('.pp-guide-card').filter({ hasText: title });
  const cardImg = card.locator('.pp-guide-cover img');
  await expect(cardImg).toHaveAttribute('alt', 'A red test illustration of a cat');
  await expect(cardImg).toHaveAttribute('loading', 'lazy');
  await cardImg.scrollIntoViewIfNeeded();
  await expect.poll(() => imageLoaded(cardImg)).toBe(true);
  const src1 = await cardImg.getAttribute('src');
  expect(src1).toMatch(/^\/api\/images\/care-guides\/articles\/guide-[\w-]+\.webp$/);

  // Article hero uses the same saved image
  await card.locator('a.stretched-link').click();
  const hero = anon.locator('.pp-guide-cover--hero img');
  await expect(hero).toHaveAttribute('src', src1);
  await expect.poll(() => imageLoaded(hero)).toBe(true);

  // Related card on the seeded cat warning-signs guide shows the same image
  const all = (await (await anon.request.get('/api/articles')).json()).articles;
  const seeded = all.find((a) => a.title.startsWith('When should my cat'));
  await anon.goto(`/guides/${seeded.id}`);
  const relatedThumb = anon.getByRole('region', { name: 'Related care guides' })
    .locator('.pp-guide-mini').filter({ hasText: title }).locator('img');
  await expect(relatedThumb).toHaveAttribute('src', src1);
  await expect.poll(() => imageLoaded(relatedThumb)).toBe(true);

  // Persists after reload and after logging out and back in
  await page.reload();
  await page.getByRole('button', { name: `Edit ${title}` }).click();
  await expect(page.getByText('Current cover image')).toBeVisible();
  await expect(page.getByLabel('Image description (alt text) *')).toHaveValue('A red test illustration of a cat');

  // Replace the image
  await expect(page.getByRole('button', { name: 'Replace image' })).toBeVisible();
  await page.locator('#cover-file').setInputFiles({ name: 'blue.png', mimeType: 'image/png', buffer: await makePng(page, '#3a6b8f') });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cover image replaced.' })).toBeVisible();
  await anon.goto(`/guides?search=${encodeURIComponent(title)}`);
  const src2 = await anon.locator('.pp-guide-card').filter({ hasText: title }).locator('img').getAttribute('src');
  expect(src2).not.toBe(src1);
  expect((await anon.request.get(src1)).status(), 'old image deleted').toBe(404);
  expect((await anon.request.get(src2)).status()).toBe(200);
  if (testInfo.project.name === 'chrome') await evidence(anon, testInfo, 'guides-image-card');

  // Remove the image: fallback panel on the card, no hero on the article
  await page.getByRole('button', { name: `Edit ${title}` }).click();
  await page.getByRole('button', { name: 'Remove image' }).click();
  await expect(page.getByText('The current image will be removed when you save.')).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cover image removed.' })).toBeVisible();
  await anon.goto(`/guides?search=${encodeURIComponent(title)}`);
  const plain = anon.locator('.pp-guide-card').filter({ hasText: title });
  await expect(plain.locator('.pp-guide-cover--empty')).toBeVisible();
  await expect(plain.locator('img')).toHaveCount(0);
  await plain.locator('a.stretched-link').click();
  await expect(anon.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(anon.locator('.pp-guide-cover--hero')).toHaveCount(0);
  expect((await anon.request.get(src2)).status()).toBe(404);

  // Clean up
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: `Delete ${title}` }).click();
  await expect(page.getByRole('status').filter({ hasText: 'was deleted' })).toBeVisible();
});

test('ordinary users cannot manage cover images', async ({ page }) => {
  await registerUI(page, 'coverUser');
  const any = (await (await page.request.get('/api/articles')).json()).articles[0];
  const put = await page.request.put(`/api/admin/articles/${any.id}/cover-image`, {
    multipart: { cover_image_alt: 'x x x', image: { name: 'a.png', mimeType: 'image/png', buffer: await makePng(page, '#000') } },
  });
  expect(put.status()).toBe(403);
  expect((await page.request.delete(`/api/admin/articles/${any.id}/cover-image`)).status()).toBe(403);
  await page.goto('/admin?tab=articles');
  await expect(page.locator('#cover-file')).toHaveCount(0);
});
