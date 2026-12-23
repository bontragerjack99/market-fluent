// Offline checks for the earnings calendar. Run: node tests/earnings-calendar.mjs
import assert from 'node:assert/strict';
import { splitCalendar } from '../scripts/earnings-calendar.mjs';
const now = new Date('2026-12-23T12:00:00Z');
const row = (symbol, date, revenueEstimate, epsActual = null, revenueActual = null) => ({ symbol, date, revenueEstimate, epsActual, revenueActual });
const r = splitCalendar([
  row('WS', '2026-12-28', 3e9), row('AAA', '2026-12-23', 2e9),
  row('BIG', '2026-12-22', 5e9, 1.2, 5.1e9), row('NOEST', '2026-12-22', null, 0.4, 2e9),
  row('OLD', '2026-12-18', 5e9, 1.2, 5.1e9), row('PAYX', '2026-12-17', 1659118199),
  row('SMALL', '2026-12-28', 6e8), row('SHELL', '2026-12-28', null),
], now);
const ids = (l) => l.map((x) => x.symbol);
assert.deepEqual(ids(r.upcoming), ['AAA', 'WS'], 'upcoming is large companies from today on, in date order');
assert.deepEqual(ids(r.reported), ['BIG', 'NOEST'], 'reported covers the past 2 days, including companies with no estimate');
assert.deepEqual(ids(r.unconfirmed), ['PAYX'], 'a passed date without results is flagged, not dropped');
console.log('✓ earnings calendar checks pass');
