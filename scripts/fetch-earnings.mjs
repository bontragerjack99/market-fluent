// Earnings calendar and EPS/revenue estimates from Finnhub's free tier.
// Env: FINNHUB_API_KEY (free: https://finnhub.io/register). Writes site/data/earnings.json.
// Only companies with a revenue estimate of $1B+ per quarter are kept, so the list stays focused on large companies.
// The free calendar is incomplete: some companies are missing and some dates are wrong. See splitCalendar and meta.note.
import { readJSON, writeJSON, getJSON, sleep, redact } from './lib.mjs';
import { splitCalendar, ymd, daysFrom } from './earnings-calendar.mjs';
const KEY = process.env.FINNHUB_API_KEY;
if (!KEY) { console.log('FINNHUB_API_KEY not set: leaving earnings.json unchanged.'); process.exit(0); }
const now = new Date();
const calendar = async (from, to) => {
  const j = await getJSON(`https://finnhub.io/api/v1/calendar/earnings?from=${from}&to=${to}&token=${KEY}`);
  if (!Array.isArray(j.earningsCalendar)) throw new Error(`calendar response for ${from} to ${to} had no list`);
  console.log(`Finnhub calendar ${from} to ${to}: ${j.earningsCalendar.length} rows`);
  return j.earningsCalendar;
};
const old = await readJSON('earnings.json');
try {
  const current = await calendar(ymd(daysFrom(now, -3)), ymd(daysFrom(now, 7)));
  // Every week has some small-company rows, so a completely empty calendar means the provider failed.
  if (!current.length) throw new Error('the earnings calendar came back empty');
  // Asked for separately so a busy season cannot push the current week past the provider's row limit.
  const earlier = await calendar(ymd(daysFrom(now, -14)), ymd(daysFrom(now, -4)));
  const cal = splitCalendar([...earlier, ...current], now);
  const rows = [...cal.reported, ...cal.upcoming, ...cal.unconfirmed];
  const names = {};
  for (const sym of [...new Set(rows.map((r) => r.symbol))].slice(0, 50)) {
    try { names[sym] = (await getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${sym}&token=${KEY}`)).name; } catch { /* name optional */ }
    await sleep(1100);
  }
  const edgar = (s) => `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(s)}&type=8-K&dateb=&owner=include&count=10`;
  const reported = cal.reported.map((r) => ({
    ticker: r.symbol, company: names[r.symbol] || r.symbol, period: `Q${r.quarter} ${r.year}`, reportedAt: `${r.date}T12:00:00Z`, reportedDateOnly: true, hour: r.hour || 'unknown', dataType: 'eod',
    figures: { revenue: { actual: r.revenueActual, estimate: r.revenueEstimate }, eps: { actual: r.epsActual, estimate: r.epsEstimate, basis: 'as reported by Finnhub, usually adjusted' } },
    links: { filing: edgar(r.symbol) },
  }));
  const listed = (r) => ({
    ticker: r.symbol, company: names[r.symbol] || r.symbol, date: r.date, hour: r.hour || 'unknown', epsEstimate: r.epsEstimate, revenueEstimate: r.revenueEstimate, dataType: 'eod',
  });
  const upcoming = cal.upcoming.map(listed), unconfirmed = cal.unconfirmed.map(listed);
  await writeJSON('earnings.json', {
    meta: { mode: 'live', generatedAt: now.toISOString(), generator: 'scripts/fetch-earnings.mjs', status: 'ok', note: `The free calendar had ${current.length} entries from 3 days ago to 7 days ahead, and ${cal.reported.length + cal.upcoming.length} are large companies with a date we can use. It can miss companies or list a wrong date, so check a company's investor relations page.` },
    estimateSource: { name: 'Finnhub consensus', note: 'Consensus estimates aggregated by Finnhub. Other providers may differ.' },
    upcoming, reported, unconfirmed,
  });
  console.log(`earnings.json: ${upcoming.length} upcoming, ${reported.length} reported, ${unconfirmed.length} past their listed date without results`);
} catch (e) {
  console.error('Earnings fetch failed:', redact(e.message, KEY));
  if (old && old.meta?.mode !== 'demo') { old.meta = { ...old.meta, status: 'error', message: `Reason: ${redact(e.message, KEY)}. Showing the last successful update.` }; await writeJSON('earnings.json', old); }
  process.exitCode = 1;
}
