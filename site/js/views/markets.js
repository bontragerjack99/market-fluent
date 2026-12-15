import { h, icon } from '../lib/dom.js';
import { loadData, loadContent, fileHealth } from '../lib/data.js';
import { num, pct, bp, pts, dateTime } from '../lib/format.js';
import { badge, change, caption, state, demoBanner, loading, pageHead } from '../lib/ui.js';
import { divergingBars } from '../lib/charts.js';
import { getTerm, defPanel } from '../lib/terms.js';
import { statusStrip } from './today.js';

const GROUPS = [['equities', 'Stocks'], ['rates', 'Treasury yields'], ['fx', 'Dollar'], ['commodities', 'Commodities'], ['volatility', 'Volatility']];
const PERIODS = [['1D', '1 day'], ['1W', '1 week'], ['1M', '1 month'], ['3M', '3 months']];
const STYLE = { defensive: ['staples', 'util', 'health'], cyclical: ['discr', 'indust', 'mat', 'fin', 'energy'], growth: ['tech', 'comm'] };
let period = '1M';
const and = (xs) => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + (xs.length > 2 ? ',' : '') + ' and ' + xs.at(-1);

const fmtVal = (i) => i.unit === 'percent' ? num(i.value) + '%' : i.unit === 'percentage points' ? num(i.value) + ' pts' : num(i.value, i.decimals ?? 2);
const fmtChg = (i) => (i.changeKind === 'bp' ? bp : i.changeKind === 'abs' ? (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)) : pct);

function row(i) {
  const t = getTerm(i.term);
  const info = t ? h('button', { type: 'button', class: 'iconbtn', 'aria-label': `What is ${i.label}?`, 'aria-expanded': 'false' }, icon('info', { size: 16 })) : null;
  const li = h('li', { class: 'qrow' },
    h('div', { class: 'q-name' }, h('span', null, i.label), info),
    h('div', { class: 'q-val' }, fmtVal(i)),
    h('div', { class: 'q-chg' }, change(i.change, { fmt: fmtChg(i), label: `${i.label} today` })),
    h('div', { class: 'q-week' }, h('span', { class: 'muted' }, '1W '), i.week == null ? 'n/a' : fmtChg(i)(i.week)),
    h('div', { class: 'q-meta' }, badge(i), h('span', null, `${i.unit} · as of ${dateTime(i.asOf)} · `, i.source?.url ? h('a', { href: i.source.url, target: '_blank', rel: 'noopener noreferrer' }, i.source.name) : i.source?.name || 'source unknown'),
      i.proxy ? h('span', { class: 'proxy' }, i.proxy) : null,
      i.index ? h('span', { class: 'proxy' }, `S&P 500 index level ${num(i.index.value)} as of ${dateTime(i.index.asOf, { dateOnly: true })} (${i.index.source?.name || 'FRED'}).`) : null));
  if (info) info.addEventListener('click', () => {
    const open = li.querySelector('.def');
    if (open) { open.remove(); info.setAttribute('aria-expanded', 'false'); return; }
    info.setAttribute('aria-expanded', 'true');
    li.append(defPanel(t, `def-${i.id}`, () => info.setAttribute('aria-expanded', 'false')));
  });
  return li;
}

function analyze(M, sectors) {
  const rel = (s, p) => (s.returns?.[p] == null || M.benchmark.returns?.[p] == null ? null : s.returns[p] - M.benchmark.returns[p]);
  const byId = Object.fromEntries(M.sectors.map((s) => [s.id, s]));
  const name = (id) => sectors.find((x) => x.id === id)?.name || id;
  const beat = Object.fromEntries(PERIODS.map(([p]) => [p, M.sectors.filter((s) => rel(s, p) > 0).length]));
  const lead = M.sectors.filter((s) => ['1W', '1M', '3M'].every((p) => rel(s, p) > 0)).map((s) => name(s.id));
  const lag = M.sectors.filter((s) => ['1W', '1M', '3M'].every((p) => rel(s, p) < 0)).map((s) => name(s.id));
  const avg = (ids, p) => { const v = ids.map((id) => rel(byId[id] || {}, p)).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const tilt = ['1W', '1M'].map((p) => (avg(STYLE.defensive, p) ?? 0) - (avg(STYLE.cyclical, p) ?? 0));
  const rank = (p) => [...M.sectors].sort((a, b) => (rel(b, p) ?? -99) - (rel(a, p) ?? -99)).map((s) => s.id);
  const r3 = rank('3M'), r1 = rank('1W');
  const rising = M.sectors.filter((s) => r3.indexOf(s.id) - r1.indexOf(s.id) >= 4).map((s) => name(s.id));
  const fading = M.sectors.filter((s) => r1.indexOf(s.id) - r3.indexOf(s.id) >= 4).map((s) => name(s.id));
  const ew = M.equalWeight ? Object.fromEntries(PERIODS.map(([p]) => [p, (M.equalWeight.returns?.[p] ?? null) - (M.benchmark.returns?.[p] ?? 0)])) : null;
  return { rel, beat, lead, lag, tilt, rising, fading, ew };
}

function interpretation(a) {
  const may = [];
  if (a.tilt[0] > 1 && a.tilt[1] > 1) may.push('Defensive sectors (Staples, Utilities, Health Care) have beaten cyclical sectors over both 1 week and 1 month. Some investors read that as caution about growth.');
  else if (a.tilt[0] < -1 && a.tilt[1] < -1) may.push('Cyclical sectors have beaten defensive sectors over both 1 week and 1 month. Some investors read that as confidence about growth.');
  else may.push('There is no consistent defensive or cyclical tilt across 1 week and 1 month. Leadership looks mixed rather than a clear style shift.');
  if (a.lead.length) may.push(`${and(a.lead)} beat the S&P 500 in all three windows (1 week, 1 month, 3 months). That is the most persistent leadership on this page.`);
  if (a.rising.length) may.push(`${and(a.rising)} moved up at least four places from the 3-month ranking to the 1-week ranking. That is a possible early change in leadership, not a confirmed one.`);
  if (a.ew) may.push(a.ew['1M'] > 0 ? 'The equal-weight S&P 500 beat the regular index over 1 month, so gains were broad rather than carried by the largest companies.' : 'The regular S&P 500 beat the equal-weight version over 1 month, so the largest companies carried more of the gains: narrow breadth.');
  return {
    may,
    cannot: ['Why the money moved. Prices show what happened, not the reason.', 'Whether the pattern will continue. Leadership changes often reverse.', 'Whether one or two giant companies, rather than the whole sector, drove the move. Sector ETFs are weighted by size.'],
    other: ['A single big earnings report or news event can move a sector for days.', 'Index rebalancing, quarter-end flows, and options expiration can cause temporary shifts.', 'Interest rate moves hit rate-sensitive sectors (Utilities, Real Estate) regardless of growth views.'],
  };
}

export async function render(root) {
  root.append(loading('Loading markets'));
  const [m, sc] = await Promise.all([loadData('market'), loadContent('sectors')]);
  root.replaceChildren(pageHead('Markets', 'Major indexes, yields, the dollar, commodities, volatility, and all 11 sectors.'));
  if (m.error) { root.append(state('error', "Couldn't load market data", `${m.error}. Check your connection and try again.`)); return; }
  const M = m.data, sectors = sc.data?.sectors || [];
  const health = fileHealth(M.meta);
  if (M.meta?.mode === 'demo') root.append(demoBanner(M.meta.message));
  else if (M.meta?.mode === 'mixed') root.append(demoBanner('Some values below are still demo values because a data source is not connected yet. Each one is tagged Demo.'));
  else if (!health.ok) root.append(state('error', 'Market data is out of date', `${health.text}. Showing the last successful update from ${dateTime(M.meta.generatedAt)}.`));
  root.append(statusStrip());

  for (const [g, title] of GROUPS) {
    const items = M.indicators.filter((i) => i.group === g);
    if (!items.length) continue;
    root.append(h('section', { class: 'card qgroup', 'aria-labelledby': `g-${g}` }, h('h2', { id: `g-${g}` }, title), h('ul', { class: 'qlist' }, items.map(row))));
  }

  // Sector rotation
  const a = analyze(M, sectors);
  const host = h('div');
  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Comparison period' });
  const draw = () => {
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.p === period)));
    const rows = M.sectors.map((s) => ({ id: s.id, label: sectors.find((x) => x.id === s.id)?.name || s.id, sub: `${s.etf} ${pct(s.returns?.[period])}`, value: a.rel(s, period) }))
      .sort((x, y) => (y.value ?? -99) - (x.value ?? -99));
    host.replaceChildren(divergingBars({
      rows, label: `Sector return minus S&P 500 return over ${period}`, onPick: (r) => { location.hash = `#/sector/${r.id}`; },
      cap: { period: PERIODS.find((p) => p[0] === period)[1] + ' to latest close', units: 'percentage points vs SPY (sector ETF return minus SPY return)', source: M.sectors[0]?.source?.name || 'unknown', asOf: M.sectors[0]?.asOf, note: M.sectors[0]?.dataType === 'demo' ? 'Demo values.' : null },
    }));
  };
  PERIODS.forEach(([p, label]) => seg.append(h('button', { type: 'button', role: 'radio', 'data-p': p, 'aria-label': label, onclick: () => { period = p; draw(); } }, p)));
  seg.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = PERIODS.findIndex((p) => p[0] === period) + (e.key === 'ArrowRight' ? 1 : -1);
    period = PERIODS[(i + PERIODS.length) % PERIODS.length][0]; draw(); seg.querySelector(`[data-p="${period}"]`).focus();
  });
  draw();

  const interp = interpretation(a);
  root.append(h('section', { class: 'card rotation', 'aria-labelledby': 'rot-h' },
    h('h2', { id: 'rot-h' }, 'Sectors vs the S&P 500'),
    h('p', { class: 'sec-sub' }, 'Bars show how much each sector beat or trailed the S&P 500. Tap a sector for what drives it.'),
    seg, host,
    h('div', { class: 'breadth' },
      h('h3', null, 'Breadth'),
      h('table', null,
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Window'), h('th', { scope: 'col' }, 'Sectors beating S&P 500'), h('th', { scope: 'col' }, 'Equal-weight vs S&P 500'))),
        h('tbody', null, PERIODS.map(([p, label]) => h('tr', null, h('th', { scope: 'row', style: 'white-space:nowrap' }, label), h('td', null, `${a.beat[p]} of ${M.sectors.length}`), h('td', null, a.ew ? pts(a.ew[p], 2) : 'n/a'))))),
      caption({ period: '1 day to 3 months', units: 'count of sectors; percentage points', source: `${M.equalWeight?.source?.name || ''} (RSP and SPY ETFs)`, asOf: M.equalWeight?.asOf })),
    h('div', { class: 'interp' },
      h('h3', null, 'What the evidence may suggest'), h('ul', null, interp.may.map((x) => h('li', null, x))),
      h('h3', null, 'What it cannot establish'), h('ul', null, interp.cannot.map((x) => h('li', null, x))),
      h('h3', null, 'Other interpretations'), h('ul', null, interp.other.map((x) => h('li', null, x))),
      h('p', { class: 'note' }, 'A short-term move is not a confirmed trend. These notes are generated by fixed rules from the numbers above, not by predicting anything.')),
    h('a', { class: 'teach', href: '#/learn/lesson/rotation' }, icon('learn', { size: 18 }), 'Teach me this: rotation or noise?', icon('chevron', { size: 16 }))));
}
