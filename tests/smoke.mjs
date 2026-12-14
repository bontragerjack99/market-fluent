// End-to-end checks at phone and desktop sizes. Run: node tests/smoke.mjs  (needs `npx playwright install chromium` once)
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';

const PORT = 8091, BASE = `http://localhost:${PORT}/`;
const SHOTS = new URL('./screenshots/', import.meta.url).pathname;
const srv = await serve(PORT);
await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch();
// Tests run against the demo fixtures so results don't depend on today's live data.
const FIX = new URL('./fixtures/', import.meta.url).pathname;
const { readFile } = await import('node:fs/promises');
const useFixtures = (ctx) => ctx.route('**/data/*.json', async (r) => {
  const name = new URL(r.request().url()).pathname.split('/').pop();
  try { await r.fulfill({ contentType: 'application/json', body: await readFile(FIX + name, 'utf8') }); } catch { await r.continue(); }
});
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fails++; };

const SIZES = [['iphone-se', 375, 667], ['iphone-15', 393, 852], ['pixel-7', 412, 915], ['desktop', 1280, 900]];
const ROUTES = ['#/', '#/markets', '#/sector/energy', '#/earnings', '#/learn', '#/learn/lesson/yields', '#/learn/glossary', '#/learn/saved', '#/learn/journal', '#/about'];

for (const [name, w, hgt] of SIZES) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: w < 900, hasTouch: w < 900, serviceWorkers: 'block' });
    await useFixtures(ctx);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    for (const r of ROUTES) {
      await page.goto(BASE + r);
      await page.waitForSelector('.view > *:not(.skeleton)');
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 1) ok(false, `${name}/${scheme} ${r}: horizontal overflow ${overflow}px`);
      if (scheme === 'light' || r === '#/') await page.screenshot({ path: `${SHOTS}${name}-${scheme}-${r.replace(/[#/]+/g, '_').replace(/^_|_$/g, '') || 'today'}.png`, fullPage: true });
    }
    ok(!errors.length, `${name}/${scheme}: no console errors${errors.length ? ' → ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
}

// Interactions (phone size)
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
await useFixtures(ctx);
const p = await ctx.newPage();
await p.goto(BASE + '#/');
await p.waitForSelector('.brief-head h1');
ok(await p.isVisible('.demo-banner'), 'demo data is labeled with a banner');
ok((await p.locator('.tile .badge').allTextContents()).every((t) => t === 'Demo'), 'every snapshot tile carries a Demo label');
await p.locator('.term').first().click();
ok(await p.isVisible('.def'), 'tapping a jargon term expands an inline definition');
ok((await p.locator('.term').first().getAttribute('aria-expanded')) === 'true', 'term button reports aria-expanded');
const layers = await p.locator('.take').first().locator('.layer-label').allTextContents();
ok(layers.length === 4, 'takeaway separates reported / market / link / uncertain');
await p.locator('.quiz .choice').first().click();
ok(await p.isVisible('.q-fb p'), 'quiz shows an explanation after answering');
await p.reload(); await p.waitForSelector('.quiz .choice');
ok(await p.locator('.quiz .choice').first().isDisabled(), 'quiz answer persists after reload');

await p.goto(BASE + '#/markets'); await p.waitForSelector('.seg');
await p.click('.seg [data-p="1W"]');
ok((await p.getAttribute('.seg [data-p="1W"]', 'aria-checked')) === 'true', 'period toggle switches to 1W');
ok((await p.locator('.dbars li').count()) === 11, 'rotation chart shows all 11 sectors');
ok(await p.isVisible('.cap'), 'chart shows period, units, source and as-of caption');
await p.locator('.dbar-row').first().click();
await p.waitForSelector('.page-head h1');
ok(p.url().includes('#/sector/'), 'tapping a sector opens its detail page');
await p.click('.page-head .save');
await p.goto(BASE + '#/learn/saved'); await p.waitForSelector('.view h1');
ok((await p.locator('.wlist li').count()) >= 1, 'saved sector appears in the watchlist');

await p.goto(BASE + '#/learn/journal'); await p.waitForSelector('textarea');
await p.fill('textarea', 'Yields and bond prices move in opposite directions.');
await p.click('text=Save note');
ok((await p.locator('.j-text').count()) === 1, 'journal note saves locally');

await p.goto(BASE + '#/learn/glossary'); await p.waitForSelector('#gq');
await p.fill('#gq', 'vix'); 
ok((await p.locator('.gentry').count()) >= 1, 'glossary search filters terms');

await p.goto(BASE + '#/earnings'); await p.waitForSelector('.er');
ok((await p.locator('.figs').count()) >= 1, 'earnings shows reported-vs-estimate tables');
ok((await p.locator('.stype').allTextContents()).some((t) => t === 'Company statement'), 'earnings statements are labeled by speaker type');

// Error state: block the briefing file (service worker off, or it would serve the cached copy)
const c2 = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: 'block' });
const p2 = await c2.newPage();
await p2.route('**/data/briefing.json', (r) => r.abort());
await p2.goto(BASE + '#/');
await p2.waitForSelector('.state-error', { timeout: 5000 }).catch(() => {});
ok(await p2.isVisible('.state-error'), 'missing briefing shows a clear error state');

await browser.close(); srv.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);
