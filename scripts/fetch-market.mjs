// Fetches end-of-day market data from free sources and writes site/data/market.json.
// Usage: node scripts/fetch-market.mjs [--sources fred,av]
// Env: FRED_API_KEY (free: https://fred.stlouisfed.org/docs/api/api_key.html)
//      ALPHAVANTAGE_API_KEY (free: https://www.alphavantage.co/support/#api-key; 25 requests/day)
// Failures never overwrite good data silently: the last good value is kept and labeled "cached".
import { readJSON, writeJSON, getJSON, sleep, nyClose, redact } from './lib.mjs';

const FRED_KEY = process.env.FRED_API_KEY, AV_KEY = process.env.ALPHAVANTAGE_API_KEY;
const arg = process.argv.indexOf('--sources');
const SOURCES = new Set((arg > 0 ? process.argv[arg + 1] : 'fred,av').split(','));
const FRED_SRC = { name: 'FRED (St. Louis Fed)', url: 'https://fred.stlouisfed.org/series/' };
const AV_SRC = { name: 'Alpha Vantage (end-of-day)', url: 'https://www.alphavantage.co/' };

// id, label, group, FRED series, unit, change kind, glossary term
const FRED_SERIES = [
  ['spx', 'S&P 500', 'equities', 'SP500', 'index points', 'pct', 'index'],
  ['ndx', 'Nasdaq Composite', 'equities', 'NASDAQCOM', 'index points', 'pct', 'index'],
  ['dji', 'Dow Jones Industrial Average', 'equities', 'DJIA', 'index points', 'pct', 'index'],
  ['us10y', '10-year Treasury yield', 'rates', 'DGS10', 'percent', 'bp', 'treasury-yield'],
  ['us2y', '2-year Treasury yield', 'rates', 'DGS2', 'percent', 'bp', 'treasury-yield'],
  ['curve', '2s10s spread', 'rates', 'T10Y2Y', 'percentage points', 'bp', 'yield-curve'],
  ['usd', 'U.S. dollar (broad index)', 'fx', 'DTWEXBGS', 'index (Jan 2006 = 100)', 'pct', 'dollar-index'],
  ['wti', 'WTI crude oil', 'commodities', 'DCOILWTICO', 'USD per barrel', 'pct', 'wti'],
  ['vix', 'VIX', 'volatility', 'VIXCLS', 'index (annualized %)', 'abs', 'vix'],
];
const AV_PROXIES = [
  ['rut', 'Russell 2000 (IWM ETF)', 'equities', 'IWM', 'small-cap', 'IWM ETF price used as a proxy for the Russell 2000 index.', 3],
  ['gold', 'Gold (GLD ETF)', 'commodities', 'GLD', 'commodity', 'GLD ETF price used as a proxy for gold. Free sources do not offer a spot gold price.', 7],
];
const SECTORS = { tech: 'XLK', fin: 'XLF', health: 'XLV', discr: 'XLY', staples: 'XLP', energy: 'XLE', indust: 'XLI', mat: 'XLB', util: 'XLU', re: 'XLRE', comm: 'XLC' };
const LOOKBACK = { '1D': 1, '1W': 5, '1M': 21, '3M': 63 };

const diff = (kind, a, b) => (a == null || b == null ? null : kind === 'pct' ? +(((a - b) / b) * 100).toFixed(3) : kind === 'bp' ? Math.round((a - b) * 100) : +(a - b).toFixed(2));
const errors = [];

async function fred([id, label, group, series, unit, kind, term]) {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${series}&api_key=${FRED_KEY}&file_type=json&sort_order=desc&limit=15`;
  const j = await getJSON(url);
  const obs = (j.observations || []).filter((o) => o.value !== '.').map((o) => ({ d: o.date, v: +o.value }));
  if (obs.length < 2) throw new Error(`not enough observations for ${series}`);
  return { id, label, group, unit, term, value: obs[0].v, change: diff(kind, obs[0].v, obs[1].v), changeKind: kind, week: obs[5] ? diff(kind, obs[0].v, obs[5].v) : null,
    asOf: nyClose(obs[0].d), dataType: ['DTWEXBGS', 'DCOILWTICO'].includes(series) ? 'official' : 'eod', source: { ...FRED_SRC, url: FRED_SRC.url + series }, decimals: 2 };
}

async function avDaily(symbol) {
  const j = await getJSON(`https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${symbol}&outputsize=compact&apikey=${AV_KEY}`);
  const ts = j['Time Series (Daily)'];
  if (!ts) throw new Error(j.Note || j.Information || j['Error Message'] || 'no data');
  const rows = Object.entries(ts).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, r]) => ({ d, c: +r['4. close'] }));
  const returns = Object.fromEntries(Object.entries(LOOKBACK).map(([k, n]) => [k, rows[n] ? +(((rows[0].c - rows[n].c) / rows[n].c) * 100).toFixed(2) : null]));
  return { rows, returns, asOf: nyClose(rows[0].d) };
}

function keep(prev, id, why) {
  if (!prev || prev.dataType === 'demo') return null;
  errors.push(`${id}: ${why}; kept last good value from ${prev.asOf}`);
  return { ...prev, dataType: 'cached' };
}

const old = (await readJSON('market.json')) || {};
const oldInd = Object.fromEntries((old.indicators || []).map((i) => [i.id, i]));
const oldSec = Object.fromEntries((old.sectors || []).map((s) => [s.id, s]));
const out = { meta: {}, indicators: [], benchmark: old.benchmark, equalWeight: old.equalWeight, sectors: [] };
let live = false;

// Same-day sources that need no key. FRED republishes both a day later, so they win when newer.
async function getText(url) { const r = await fetch(url, { headers: { 'User-Agent': 'market-fluent-data-bot' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); }
const mdy = (s) => { const [m, d, y] = s.replace(/"/g, '').split('/'); return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; };
const parseCsv = (t) => { const [head, ...rows] = t.trim().split(/\r?\n/); const cols = head.split(',').map((c) => c.replace(/"/g, '').trim()); return rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [cols[i], v.replace(/"/g, '').trim()]))); };
const sameDay = [];
try {
  const y = new Date().getUTCFullYear();
  const tUrl = (yr) => `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`;
  let rows = parseCsv(await getText(tUrl(y)));
  if (rows.length < 7) rows = rows.concat(parseCsv(await getText(tUrl(y - 1))));
  rows = rows.map((r) => ({ d: mdy(r.Date), y2: +r['2 Yr'], y10: +r['10 Yr'] })).filter((r) => r.y2 && r.y10).sort((a, b) => (a.d < b.d ? 1 : -1));
  const T = { name: 'U.S. Treasury (daily par yield curve)', url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve' };
  const mk = (id, label, unit, term, f) => ({ id, label, group: 'rates', unit, term, value: +f(rows[0]).toFixed(2), change: diff('bp', f(rows[0]), f(rows[1])), changeKind: 'bp', week: rows[5] ? diff('bp', f(rows[0]), f(rows[5])) : null, asOf: nyClose(rows[0].d), dataType: 'official', source: T, decimals: 2 });
  sameDay.push(mk('us10y', '10-year Treasury yield', 'percent', 'treasury-yield', (r) => r.y10), mk('us2y', '2-year Treasury yield', 'percent', 'treasury-yield', (r) => r.y2), mk('curve', '2s10s spread', 'percentage points', 'yield-curve', (r) => r.y10 - r.y2));
} catch (e) { errors.push(`Treasury yields: ${e.message}; using FRED`); }
try {
  const rows = parseCsv(await getText('https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv')).map((r) => ({ d: mdy(r.DATE), v: +r.CLOSE })).filter((r) => r.v).sort((a, b) => (a.d < b.d ? 1 : -1));
  sameDay.push({ id: 'vix', label: 'VIX', group: 'volatility', unit: 'index (annualized %)', term: 'vix', value: rows[0].v, change: diff('abs', rows[0].v, rows[1].v), changeKind: 'abs', week: rows[5] ? diff('abs', rows[0].v, rows[5].v) : null,
    asOf: nyClose(rows[0].d), dataType: 'eod', source: { name: 'Cboe (VIX daily history)', url: 'https://www.cboe.com/tradable_products/vix/vix_historical_data/' }, decimals: 2 });
} catch (e) { errors.push(`Cboe VIX: ${e.message}; using FRED`); }

if (SOURCES.has('fred') && FRED_KEY) {
  for (const s of FRED_SERIES) {
    try { out.indicators.push(await fred(s)); live = true; } catch (e) { const k = keep(oldInd[s[0]], s[0], redact(e.message, FRED_KEY)); if (k) out.indicators.push(k); else errors.push(`${s[0]}: ${redact(e.message, FRED_KEY)}`); }
    await sleep(600);
  }
} else {
  if (SOURCES.has('fred')) errors.push('FRED_API_KEY is not set');
  for (const s of FRED_SERIES) if (oldInd[s[0]]) out.indicators.push(oldInd[s[0]]);
}

if (SOURCES.has('av') && AV_KEY) {
  const pull = async (sym) => { const r = await avDaily(sym); await sleep(13000); return r; };
  for (const [id, label, group, sym, term, proxy, wk] of AV_PROXIES) {
    try {
      const r = await pull(sym);
      out.indicators.push({ id, label, group, unit: 'USD per share', term, proxy, value: r.rows[0].c, change: r.returns['1D'], changeKind: 'pct', week: r.returns['1W'], asOf: r.asOf, dataType: 'eod', source: AV_SRC, decimals: 2 });
      live = true;
    } catch (e) { const k = keep(oldInd[id], id, redact(e.message, AV_KEY)); if (k) out.indicators.push(k); else { errors.push(`${sym}: ${redact(e.message, AV_KEY)}`); if (oldInd[id]) out.indicators.push(oldInd[id]); } }
  }
  for (const [key, sym, label] of [['benchmark', 'SPY', 'S&P 500 (SPY)'], ['equalWeight', 'RSP', 'S&P 500 Equal Weight (RSP)']]) {
    try {
      const r = await pull(sym); out[key] = { etf: sym, label, returns: r.returns, asOf: r.asOf, dataType: 'eod', source: AV_SRC };
      if (sym === 'SPY') {
        // FRED posts the S&P 500 level a day late, so the dashboard row uses SPY's same-day close.
        out.indicators.push({ id: 'spx', label: 'S&P 500 (SPY ETF)', group: 'equities', unit: 'USD per share', term: 'index', value: r.rows[0].c, change: r.returns['1D'], changeKind: 'pct', week: r.returns['1W'],
          asOf: r.asOf, dataType: 'eod', source: AV_SRC, decimals: 2, proxy: 'SPY ETF used because FRED publishes the S&P 500 index level a day late.'});
      }
    }
    catch (e) { out[key] = keep(old[key], sym, redact(e.message, AV_KEY)) || old[key]; }
  }
  for (const [id, etf] of Object.entries(SECTORS)) {
    try { const r = await pull(etf); out.sectors.push({ id, etf, returns: r.returns, asOf: r.asOf, dataType: 'eod', source: AV_SRC }); }
    catch (e) { const k = keep(oldSec[id], id, redact(e.message, AV_KEY)); if (!k) errors.push(`${etf}: ${redact(e.message, AV_KEY)}`); out.sectors.push(k || oldSec[id]); }
  }
} else {
  if (SOURCES.has('av')) errors.push('ALPHAVANTAGE_API_KEY is not set, so sector and ETF values are still demo');
  for (const [id] of AV_PROXIES) if (oldInd[id]) out.indicators.push(oldInd[id]);
  out.sectors = old.sectors || [];
}

// For each id keep the freshest real value: a same-day source, this run's fetch, or an earlier run's newer one.
const byId = new Map();
for (const cand of [...out.indicators, ...sameDay, ...Object.values(oldInd).filter((o) => o.dataType !== 'demo' && o.dataType !== 'cached')]) {
  const cur = byId.get(cand.id);
  if (cand.id === 'spx' && !cand.source?.name?.startsWith('Alpha')) continue; // S&P row is SPY-based; FRED level goes in .index below
  if (!cur || (cur.dataType === 'demo' && cand.dataType !== 'demo') || (cand.dataType !== 'demo' && cand.asOf > cur.asOf)) byId.set(cand.id, cand);
}
const fredSpx = out.indicators.find((i) => i.id === 'spx' && i.source?.url?.includes('SP500'));
if (byId.has('spx') && fredSpx) byId.get('spx').index = { value: fredSpx.value, asOf: fredSpx.asOf, source: fredSpx.source };
else if (!byId.has('spx') && fredSpx) byId.set('spx', fredSpx); // no SPY data yet: fall back to FRED, labeled with its date
out.indicators = [...byId.values()];

// Keep a stable display order.
const order = [...FRED_SERIES.map((s) => s[0]), ...AV_PROXIES.map((s) => s[0])];
const pos = { spx: 0, ndx: 1, dji: 2, rut: 3, us10y: 4, us2y: 5, curve: 6, usd: 7, wti: 8, gold: 9, vix: 10 };
out.indicators.sort((a, b) => (pos[a.id] ?? order.indexOf(a.id)) - (pos[b.id] ?? order.indexOf(b.id)));
out.sectors = out.sectors.filter(Boolean);

if (!live && !errors.length) { console.log('No API keys set: leaving demo data in place.'); process.exit(0); }
const stillDemo = [...out.indicators, ...out.sectors].some((x) => x.dataType === 'demo');
out.meta = {
  mode: stillDemo ? 'mixed' : 'live', generatedAt: new Date().toISOString(), generator: 'scripts/fetch-market.mjs',
  status: errors.length ? (live ? 'partial' : 'error') : 'ok', message: errors.length ? `Some sources failed: ${errors.join('; ')}` : undefined,
};
await writeJSON('market.json', out);
console.log(`market.json written: status ${out.meta.status}`); if (errors.length) console.log(errors.join('\n'));
