// Loads published JSON and classifies how fresh each value is.
// Rule: never present demo, cached, delayed, or stale values as live.
const BASE = new URL('../../data/', import.meta.url);
const CONTENT = new URL('../../content/', import.meta.url);
const memo = new Map();

async function getJSON(url, { force } = {}) {
  const key = url.toString();
  if (!force && memo.has(key)) return memo.get(key);
  const p = fetch(url, { cache: force ? 'reload' : 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data) => ({ data, error: null }))
    .catch((e) => { memo.delete(key); return { data: null, error: e.message || 'Network error' }; });
  memo.set(key, p);
  return p;
}
export const loadData = (name, opts) => getJSON(new URL(`${name}.json`, BASE), opts);
export const loadContent = (name) => getJSON(new URL(`${name}.json`, CONTENT));
export function clearMemo() { memo.clear(); }

const DAY = 864e5;
export const TYPES = {
  live: { label: 'Live', tone: 'live', help: 'Real-time price.' },
  delayed: { label: 'Delayed', tone: 'delayed', help: 'Delayed by the provider, typically 15 minutes or more.' },
  eod: { label: 'Close', tone: 'eod', help: 'Official end-of-day value from the last completed session.' },
  cached: { label: 'Cached', tone: 'cached', help: 'The latest refresh failed, so this is the last value that loaded successfully.' },
  stale: { label: 'Stale', tone: 'stale', help: 'Older than expected for this kind of data. Treat with caution.' },
  demo: { label: 'Demo', tone: 'demo', help: 'Illustrative value for testing the layout. Not real market data.' },
  official: { label: 'Official', tone: 'eod', help: 'Published by a government or central bank source, on its own schedule.' },
};
// Max age before a value of each type is flagged stale (calendar days; allows for weekends and holidays).
const MAX_AGE = { live: 0.02, delayed: 1, eod: 4, official: 10, cached: 4 };

export function freshness(item, now = Date.now()) {
  const t = item?.dataType || 'demo';
  if (t === 'demo') return TYPES.demo;
  if (!item.asOf) return TYPES.stale;
  const ageDays = (now - new Date(item.asOf).getTime()) / DAY;
  if (ageDays > (MAX_AGE[t] ?? 4)) return { ...TYPES.stale, help: `${TYPES.stale.help} Last value is from ${Math.round(ageDays)} days ago.` };
  return TYPES[t] || TYPES.stale;
}

// File-level health: did today's pipeline run?
export function fileHealth(meta, now = Date.now()) {
  if (!meta) return { ok: false, tone: 'stale', text: 'Data file missing' };
  if (meta.mode === 'demo') return { ok: true, tone: 'demo', text: 'Demo data' };
  const ageH = (now - new Date(meta.generatedAt).getTime()) / 36e5;
  if (meta.status === 'error') return { ok: false, tone: 'stale', text: `Last refresh failed. ${meta.message || ''}`.trim() };
  if (meta.status === 'partial') return { ok: false, tone: 'stale', text: 'Some sources failed in the latest refresh' };
  if (ageH > 40) return { ok: false, tone: 'stale', text: 'Not refreshed in the last day' };
  return { ok: true, tone: 'live', text: 'Up to date' };
}
