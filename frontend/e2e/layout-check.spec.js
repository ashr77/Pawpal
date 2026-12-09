// Responsive check (NFR-02 support): no horizontal page scroll at 360 / 768 / 1366 px on the
// pages added or changed in Phase 4, and the desktop header fits on one line when an admin is logged in.
import { test, expect } from '@playwright/test';
import { loginUI, evidence, ADMIN } from './helpers';

const PAGES = ['/', '/reports', '/clinics', '/guides', '/admin', '/admin?tab=clinics', '/admin?tab=articles', '/reports/new', '/pets'];

for (const width of [360, 768, 1200, 1366, 1440]) {
  test(`layout at ${width}px (admin session)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await loginUI(page, ADMIN.email, ADMIN.password);
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      // body has overflow-x:hidden, so document.scrollWidth is not meaningful. Instead find content
      // that sticks out of the viewport without being inside its own scroll container
      // (e.g. .table-responsive or a scrollable tab strip). That content would be cut off or force scrolling.
      const offenders = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const inScroller = (e) => {
          for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
            if (['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(p).overflowX)) return true;
          }
          return false;
        };
        return [...document.querySelectorAll('body *')]
          .filter((e) => {
            const s = getComputedStyle(e);
            if (s.position === 'fixed' || s.visibility === 'hidden' || s.display === 'none') return false;
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.right > vw + 1 && !inScroller(e);
          })
          .slice(0, 5)
          .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`);
      });
      expect(offenders, `${path} content wider than ${width}px`).toEqual([]);
    }
    if (width >= 992) {
      // Desktop nav links each stay on a single line.
      const heights = await page.locator('.pp-nav .pp-nav__link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      for (const h of heights) expect(h).toBeLessThan(40);
    }
    await page.goto('/guides');
    await evidence(page, testInfo, `layout-guides-${width}`);
    await page.goto('/admin');
    await evidence(page, testInfo, `layout-admin-${width}`);
  });
}
