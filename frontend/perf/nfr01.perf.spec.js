// NFR-01: 20 timed loads each of the Rescue Feed, Veterinary Directory and Knowledge Hub.
// Pass condition (official): primary content rendered within 3 s in at least 18 of 20 loads per page.
//
// Dataset (official minimum): >= 30 reports, >= 10 clinics, >= 6 published guides.
// "Primary content rendered" = every list item for the dataset is in the DOM and the loading spinner is gone.
// Each load uses a NEW browser context (empty cache, no cookies): a first-time visitor.
// Time = performance.now() at the moment the content condition first holds (ms since navigation start).
import { test, expect, request as pwRequest } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const API = 'http://localhost:5099';
const LOADS = 20;
const LIMIT_MS = 3000;
const REQUIRED_PASSES = 18;
// PERF_PROFILE=throttled: informational stress run (not the official lab setup): Chrome network emulation
// (100 ms latency, 10 Mbit/s down, 5 Mbit/s up) plus 4x CPU slowdown.
const THROTTLED = process.env.PERF_PROFILE === 'throttled';
const OUT = path.resolve(import.meta.dirname, `../../docs/evidence/fr/nfr01-performance${THROTTLED ? '-throttled' : ''}.json`);

async function seed() {
  const admin = await pwRequest.newContext({ baseURL: API });
  expect((await admin.post('/api/auth/login', { data: { email: 'admin@pawpal.com', password: 'Admin123!' } })).status()).toBe(200);
  const reporter = await pwRequest.newContext({ baseURL: API });
  const email = `perf-${Date.now()}@pawpal.test`;
  expect((await reporter.post('/api/auth/register', { data: { name: 'Perf Reporter', email, password: 'Password123!' } })).status()).toBe(201);

  const types = ['Injured', 'Abandoned', 'Stray', 'Lost', 'Found'];
  const urg = ['Critical', 'Urgent', 'Normal'];
  const areas = ['Dhanmondi', 'Mirpur', 'Uttara', 'Gulshan', 'Banani', 'Mohammadpur'];
  let have = (await (await reporter.get('/api/reports')).json()).reports.length;
  for (let i = 0; have < 32; i++, have++) {
    const r = await reporter.post('/api/reports', {
      data: {
        report_type: types[i % 5], animal_type: i % 2 ? 'Dog' : 'Cat', urgency: urg[i % 3],
        location: `${areas[i % 6]} road ${i + 1}, Dhaka`, animal_condition: 'Needs attention',
        description: `Performance dataset report number ${i + 1}: animal needs help near the main road.`,
        contact_information: '01700000000',
      },
    });
    expect(r.status()).toBe(201);
  }
  let clinics = (await (await admin.get('/api/clinics')).json()).clinics.length;
  for (let i = 0; clinics < 12; i++, clinics++) {
    expect((await admin.post('/api/admin/clinics', {
      data: { name: `Perf Vet Clinic ${i + 1}`, address: `House ${i + 1}, Road 5, Dhaka`, area: areas[i % 6], phone: `0171000${1000 + i}`, services: 'Vaccinations, Deworming, Consultation' },
    })).status()).toBe(201);
  }
  const counts = {
    reports: (await (await admin.get('/api/reports')).json()).reports.length,
    clinics: (await (await admin.get('/api/clinics')).json()).clinics.length,
    articles: (await (await admin.get('/api/articles')).json()).articles.length,
  };
  await admin.dispose();
  await reporter.dispose();
  return counts;
}

const PAGES = (c) => [
  { key: 'rescue_feed', path: '/reports', min: c.reports, selector: 'main a.btn[href^="/reports/"]:not([href="/reports/new"])' },
  { key: 'vet_directory', path: '/clinics', min: c.clinics, selector: 'main a.btn[href^="/clinics/"]' },
  { key: 'knowledge_hub', path: '/guides', min: c.articles, selector: 'main a.stretched-link[href^="/guides/"]' },
];

test('NFR-01: 20 timed loads per page, 3 s threshold, 18/20 required', async ({ browser }) => {
  const counts = await seed();
  expect(counts.reports).toBeGreaterThanOrEqual(30);
  expect(counts.clinics).toBeGreaterThanOrEqual(10);
  expect(counts.articles).toBeGreaterThanOrEqual(6);

  const results = { measuredAt: new Date().toISOString(), setup: {
    frontend: 'production build (vite build) served by vite preview on :5176',
    api: 'isolated test API on :5099, throwaway PostgreSQL 16 container (fresh), local auth/storage',
    browser: `Google Chrome (stable channel) ${browser.version()}`, network: THROTTLED ? 'INFORMATIONAL: CDP throttling 100 ms latency, 10/5 Mbit/s, CPU 4x slower' : 'localhost, no throttling (official lab setup)',
    loads: LOADS, limitMs: LIMIT_MS, requiredPasses: REQUIRED_PASSES, dataset: counts,
    method: 'new browser context per load (cold cache, anonymous); time = performance.now() when all list items are rendered and no spinner is visible',
  }, pages: {} };

  for (const pg of PAGES(counts)) {
    const times = [];
    for (let i = 0; i < LOADS; i++) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      if (THROTTLED) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (5 * 1024 * 1024) / 8 });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      }
      await page.goto(pg.path, { waitUntil: 'commit' });
      const handle = await page.waitForFunction(
        ({ selector, min }) => {
          const ready = document.querySelectorAll(selector).length >= min && !document.querySelector('.spinner-border');
          return ready ? performance.now() : false;
        },
        { selector: pg.selector, min: pg.min },
        { polling: 'raf', timeout: 30_000 }
      );
      times.push(Math.round(await handle.jsonValue()));
      await ctx.close();
    }
    const passes = times.filter((t) => t <= LIMIT_MS).length;
    const sorted = [...times].sort((a, b) => a - b);
    results.pages[pg.key] = {
      path: pg.path, itemsRequired: pg.min, timesMs: times, passes, of: LOADS,
      minMs: sorted[0], medianMs: sorted[Math.floor(LOADS / 2)], p90Ms: sorted[Math.ceil(LOADS * 0.9) - 1], maxMs: sorted[LOADS - 1],
      result: passes >= REQUIRED_PASSES ? 'PASS' : 'FAIL',
    };
    console.log(`${pg.key}: ${passes}/${LOADS} within ${LIMIT_MS} ms; median ${results.pages[pg.key].medianMs} ms; max ${results.pages[pg.key].maxMs} ms`);
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
  for (const r of Object.values(results.pages)) expect(r.passes, `${r.path}`).toBeGreaterThanOrEqual(REQUIRED_PASSES);
});
