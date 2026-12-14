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
    try { const r = await pull(sym); out[key] = { etf: sym, label, returns: r.returns, asOf: r.asOf, dataType: 'eod', source: AV_SRC }; }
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
