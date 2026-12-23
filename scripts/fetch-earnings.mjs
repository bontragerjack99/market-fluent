// Earnings calendar and EPS/revenue estimates from Finnhub's free tier.
// Env: FINNHUB_API_KEY (free: https://finnhub.io/register). Writes site/data/earnings.json.
// Only companies with a revenue estimate of $1B+ per quarter are kept, so the list stays focused on large companies.
import { readJSON, writeJSON, getJSON, sleep, redact } from './lib.mjs';
const KEY = process.env.FINNHUB_API_KEY;
if (!KEY) { console.log('FINNHUB_API_KEY not set: leaving earnings.json unchanged.'); process.exit(0); }
const MIN_REV = 1e9;
const ymd = (d) => d.toISOString().slice(0, 10);
const now = new Date();
const from = ymd(new Date(now - 3 * 864e5)), to = ymd(new Date(+now + 7 * 864e5));
const old = await readJSON('earnings.json');
try {
  const j = await getJSON(`https://finnhub.io/api/v1/calendar/earnings?from=${from}&to=${to}&token=${KEY}`);
  const all = j.earningsCalendar || [];
  const missing = all.filter((r) => r.revenueEstimate == null);
  console.log(`Finnhub calendar ${from} to ${to}: ${all.length} rows, ${missing.length} without a revenue estimate`);
  console.log('DBG missing:', missing.map((r) => `${r.symbol}/${r.date}/${r.epsEstimate}/${r.epsActual}/${r.revenueActual}`).join(' '));
  for (const q of ['PAYX', 'KBH', 'WS', 'CAG', 'NKE']) {
    const a = await getJSON(`https://finnhub.io/api/v1/calendar/earnings?from=2026-12-01&to=2027-01-31&symbol=${q}&token=${KEY}`);
    console.log('DBG sym', q, JSON.stringify(a.earningsCalendar));
    const pr = await getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${q}&token=${KEY}`); console.log('DBG prof', q, pr.name, pr.marketCapitalization);
  }
  const big = (r) => Math.max(r.revenueEstimate || 0, r.revenueActual || 0);
  console.log('Largest by revenue:', [...all].sort((a, b) => big(b) - big(a)).slice(0, 15).map((r) => `${r.symbol} ${r.date} est=${r.revenueEstimate} act=${r.revenueActual}`).join('; ') || 'none');
  const rows = all.filter((r) => (r.revenueEstimate || 0) >= MIN_REV);
  const names = {};
  for (const sym of [...new Set(rows.map((r) => r.symbol))].slice(0, 50)) {
    try { names[sym] = (await getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${sym}&token=${KEY}`)).name; } catch { /* name optional */ }
    await sleep(1100);
  }
  const today = ymd(now);
  const edgar = (s) => `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(s)}&type=8-K&dateb=&owner=include&count=10`;
  const reported = rows.filter((r) => r.epsActual != null && r.date <= today && r.date >= ymd(new Date(now - 2 * 864e5))).map((r) => ({
    ticker: r.symbol, company: names[r.symbol] || r.symbol, period: `Q${r.quarter} ${r.year}`, reportedAt: `${r.date}T12:00:00Z`, reportedDateOnly: true, hour: r.hour || 'unknown', dataType: 'eod',
    figures: { revenue: { actual: r.revenueActual, estimate: r.revenueEstimate }, eps: { actual: r.epsActual, estimate: r.epsEstimate, basis: 'as reported by Finnhub, usually adjusted' } },
    links: { filing: edgar(r.symbol) },
  }));
  const upcoming = rows.filter((r) => r.date >= today && r.epsActual == null).sort((a, b) => (a.date < b.date ? -1 : 1)).map((r) => ({
    ticker: r.symbol, company: names[r.symbol] || r.symbol, date: r.date, hour: r.hour || 'unknown', epsEstimate: r.epsEstimate, revenueEstimate: r.revenueEstimate, dataType: 'eod',
  }));
  await writeJSON('earnings.json', {
    meta: { mode: 'live', generatedAt: now.toISOString(), generator: 'scripts/fetch-earnings.mjs', status: 'ok' },
    estimateSource: { name: 'Finnhub consensus', note: 'Consensus estimates aggregated by Finnhub. Other providers may differ.' },
    upcoming, reported,
  });
  console.log(`earnings.json: ${upcoming.length} upcoming, ${reported.length} reported`);
} catch (e) {
  console.error('Earnings fetch failed:', redact(e.message, KEY));
  if (old && old.meta?.mode !== 'demo') { old.meta = { ...old.meta, status: 'error', message: 'Latest refresh failed; showing the last successful update.' }; await writeJSON('earnings.json', old); }
  process.exitCode = 1;
}
