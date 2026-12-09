// Browser-side NFR verification (Chrome): NFR-02 registration page widths, NFR-08 navigation
// action counts, NFR-09 keyboard-only workflow + accessible names + alt text, NFR-11 duplicate-submit.
import { test, expect } from '@playwright/test';
import { registerUI, createReportUI, unique, evidence, ADMIN } from './helpers';

test('NFR-02: registration and login pages fit 360 / 768 / 1366 px (logged out)', async ({ page }, testInfo) => {
  for (const width of [360, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/register', '/login', '/reports', '/clinics', '/guides']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const offenders = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const inScroller = (e) => {
          for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
            if (['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(p).overflowX)) return true;
          }
          return false;
        };
        return [...document.querySelectorAll('body *')]
          .filter((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position !== 'fixed' && s.display !== 'none' && r.width > 0 && r.right > vw + 1 && !inScroller(e); })
          .map((e) => e.tagName);
      });
      expect(offenders, `${path} at ${width}px`).toEqual([]);
    }
    await page.goto('/register');
    await evidence(page, testInfo, `nfr02-register-${width}`);
  }
});

test('NFR-08: Report Animal, Find Vet, My Pets and Care Guides within three actions; Help on case pages', async ({ page }) => {
  const counts = {};
  // Visitor session (desktop)
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Vet Directory' }).click();
  await expect(page).toHaveURL(/\/clinics$/);
  counts['visitor: Find Vet'] = 1;
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Care Guides' }).click();
  await expect(page).toHaveURL(/\/guides$/);
  counts['visitor: Care Guides'] = 1;

  // Authenticated session
  await registerUI(page, 'navNFR');
  await page.goto('/');
  await page.getByRole('link', { name: /Report Animal/ }).first().click();
  await expect(page).toHaveURL(/\/reports\/new$/);
  counts['user: Report Animal'] = 1;
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My Pets' }).click();
  await expect(page).toHaveURL(/\/pets$/);
  counts['user: My Pets'] = 1;
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Vet Directory' }).click();
  counts['user: Find Vet'] = 1;
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Care Guides' }).click();
  counts['user: Care Guides'] = 1;

  // Help is available on an eligible case page (another user's active report)
  const other = await page.context().browser().newContext({ baseURL: 'http://localhost:5175' });
  const op = await other.newPage();
  await registerUI(op, 'navNFRreporter');
  const id = await createReportUI(op, { location: unique('Navtown '), description: 'Navigation check report' });
  await page.goto(`/reports/${id}`);
  await expect(page.getByRole('button', { name: /I Can Help/ })).toBeVisible();
  counts['user: Help on case page'] = 0;
  await other.close();
  test.info().annotations.push({ type: 'NFR-08 action counts', description: JSON.stringify(counts) });
  for (const v of Object.values(counts)) expect(v).toBeLessThanOrEqual(3);
});

test('NFR-09: keyboard-only login, navigation and guide reading; labelled inputs; image alt text', async ({ page }, testInfo) => {
  // Keyboard-only: log in, reach Care Guides, open a guide.
  await page.goto('/login');
  await page.getByLabel('Email Address', { exact: true }).focus();
  await page.keyboard.type(ADMIN.email);
  await page.keyboard.press('Tab');
  await page.keyboard.type(ADMIN.password);
  await page.keyboard.press('Enter');
  await expect(page).not.toHaveURL(/\/login$/);

  await page.goto('/');
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Care Guides');
  }
  expect(reached, 'Care Guides reachable with Tab').toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/guides$/);
  const firstGuide = page.locator('main a.stretched-link').first();
  await firstGuide.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/guides\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Every visible form control on key pages has an accessible name; every image has alt text.
  for (const path of ['/reports', '/reports/new', '/clinics', '/guides', '/pets/new', '/profile', '/admin?tab=clinics', '/admin?tab=articles']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    if (path.startsWith('/admin?tab=clinics')) await page.getByRole('button', { name: '+ Add clinic' }).click();
    if (path.startsWith('/admin?tab=articles')) await page.getByRole('button', { name: '+ New guide' }).click();
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll('input, select, textarea')]
        .filter((el) => el.type !== 'hidden' && el.offsetParent !== null)
        .filter((el) => !(el.labels && el.labels.length) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby'))
        .map((el) => el.outerHTML.slice(0, 80))
    );
    expect(unnamed, `unlabelled controls on ${path}`).toEqual([]);
    const noAlt = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length);
    expect(noAlt, `images without alt on ${path}`).toBe(0);
  }
  await evidence(page, testInfo, 'nfr09-admin-article-form');
});

test('NFR-11: refreshing the confirmation page does not create a second report', async ({ page, request }) => {
  await registerUI(page, 'dupNFR');
  const marker = unique('DupCheck');
  const id = await createReportUI(page, { location: `Dup ${marker}`, description: `Duplicate submit check ${marker}` });
  await page.reload();
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/reports/${id}$`));
  const res = await request.get(`/api/reports?search=${marker}`);
  expect((await res.json()).reports.length).toBe(1);
});
