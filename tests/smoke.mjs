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
const ROUTES = ['#/', '#/learn/review', '#/learn/predictions', '#/markets', '#/sector/energy', '#/earnings', '#/learn', '#/learn/lesson/yields', '#/learn/glossary', '#/learn/reading', '#/learn/saved', '#/learn/journal', '#/about'];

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
ok(await p.isVisible('.reading .rl-claim'), "today's reading-the-market lesson shows on Today");
ok((await p.locator('.reading .rl-why li').count()) >= 2, 'reading lesson explains why the tempting read goes too far');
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
await p.waitForURL(/#\/sector\//); await p.waitForSelector('a.back');
ok(p.url().includes('#/sector/'), 'tapping a sector opens its detail page');
await p.click('.page-head .save');
await p.goto(BASE + '#/learn/saved'); await p.waitForSelector('.view h1');
ok((await p.locator('.wlist li').count()) >= 1, 'saved sector appears in the watchlist');

await p.goto(BASE + '#/learn'); await p.waitForSelector('.view h1');
await p.click('a.navcard[href="#/learn/reading"]'); await p.waitForSelector('.reading');
ok((await p.locator('.reading').count()) >= 1, 'Learn links to the archive of reading lessons');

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

// Spaced review: a wrong quiz answer queues its term, which comes back when due
const c3 = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
await useFixtures(c3);
const p3 = await c3.newPage();
await p3.goto(BASE + '#/'); await p3.waitForSelector('.quiz .choice');
await p3.locator('.quiz .q').first().locator('.choice').nth(0).click(); // wrong (answer is 1)
const rv = await p3.evaluate(() => JSON.parse(localStorage.getItem('mf.v1')).review);
ok(rv['equal-weight']?.box === 0, 'missed quiz term enters the review queue');
await p3.evaluate(() => { const s = JSON.parse(localStorage.getItem('mf.v1')); s.review['equal-weight'].due = '2000-01-01'; localStorage.setItem('mf.v1', JSON.stringify(s)); });
await p3.goto(BASE + '#/learn'); await p3.reload(); await p3.waitForSelector('.view h1');
ok(await p3.isVisible('a.navcard.due[href="#/learn/review"]'), 'due review shows on the Learn page');
await p3.goto(BASE + '#/learn/review'); await p3.waitForSelector('.fc-term');
await p3.click('text=Show definition'); await p3.click('text=I knew it');
const rv2 = await p3.evaluate(() => JSON.parse(localStorage.getItem('mf.v1')).review['equal-weight']);
ok(rv2.box === 1 && rv2.due > '2000-01-01', 'recalling a term moves it to the next interval');

// Glossary growth
await p3.goto(BASE + '#/learn/glossary'); await p3.waitForSelector('#gq');
await p3.fill('#gq', 'term premium');
ok((await p3.locator('.gentry .badge', { hasText: 'New' }).count()) === 1, 'term added by the briefing appears with a New label');

// Prediction log: make a call on Today, check it a week later
await p3.goto(BASE + '#/'); await p3.waitForSelector('details.call');
await p3.click('details.call summary'); await p3.waitForSelector('#pred-today');
await p3.fill('#pred-today', 'Tech keeps lagging the S&P 500 this week');
await p3.click('text=Save prediction');
await p3.waitForSelector('.callmade', { timeout: 3000 }).catch(() => {});
ok(await p3.isVisible('.callmade'), "today's call shows on Today after saving");
await p3.evaluate(() => { const s = JSON.parse(localStorage.getItem('mf.v1')); s.predictions[0].checkOn = '2000-01-01'; localStorage.setItem('mf.v1', JSON.stringify(s)); });
await p3.reload(); await p3.waitForSelector('.view h1');
ok(await p3.isVisible('a.navcard.due[href="#/learn/predictions"]'), 'a prediction past its check date is flagged on Today');
await p3.goto(BASE + '#/learn/predictions'); await p3.waitForSelector('.resolve');
await p3.click('.resolve >> text=Wrong');
ok((await p3.locator('.o-wrong').count()) === 1, 'prediction can be marked right, wrong, or mixed');
ok(await p3.isVisible('text=Your track record'), 'track record by confidence appears after a check');
await c3.close();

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
