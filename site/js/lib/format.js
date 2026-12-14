const nf = (min, max) => new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
const n2 = nf(2, 2), n1 = nf(1, 1), n0 = nf(0, 0);
const MINUS = '−';

export const sign = (v) => (v > 0 ? '+' : v < 0 ? MINUS : '');
export const num = (v, d = 2) => (v == null || Number.isNaN(v) ? '—' : (d === 0 ? n0 : d === 1 ? n1 : n2).format(v));
export const pct = (v, d = 2) => (v == null || Number.isNaN(v) ? '—' : sign(v) + (d === 1 ? n1 : n2).format(Math.abs(v)) + '%');
export const pts = (v, d = 1) => (v == null ? '—' : sign(v) + (d === 1 ? n1 : n2).format(Math.abs(v)) + ' pts');
export const bp = (v) => (v == null ? '—' : sign(v) + n0.format(Math.abs(v)) + ' bp');
export const dir = (v) => (v == null || Math.abs(v) < 1e-9 ? 'flat' : v > 0 ? 'up' : 'down');
export const money = (v, unit = '') => {
  if (v == null) return '—';
  const a = Math.abs(v);
  const s = a >= 1e9 ? n2.format(a / 1e9) + 'B' : a >= 1e6 ? n1.format(a / 1e6) + 'M' : n2.format(a);
  return (v < 0 ? MINUS : '') + '$' + s + unit;
};

const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
export function dateTime(iso, { tz = userTz, withTz = true, dateOnly = false } = {}) {
  if (!iso) return 'unknown time';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return 'unknown time';
  const opts = dateOnly
    ? { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }
    : { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(withTz ? { timeZoneName: 'short' } : {}) };
  return new Intl.DateTimeFormat('en-US', opts).format(d);
}
export const dateOnly = (iso, tz) => dateTime(iso, { tz, dateOnly: true });
export const etTime = (iso) => dateTime(iso, { tz: 'America/New_York' });

// Relative age; switches to absolute after a week (Emil's cheatsheet).
export function age(iso, now = Date.now()) {
  const ms = now - new Date(iso).getTime();
  if (Number.isNaN(ms)) return 'unknown';
  const m = Math.round(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const hrs = Math.round(m / 60);
  if (hrs < 48) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  if (days <= 7) return `${days} days ago`;
  return dateOnly(iso);
}
export const plural = (n, one, many) => `${n} ${new Intl.PluralRules('en-US').select(n) === 'one' ? one : many}`;
