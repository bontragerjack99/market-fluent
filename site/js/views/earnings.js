import { h, icon } from '../lib/dom.js';
import { loadData, loadContent, fileHealth } from '../lib/data.js';
import { num, pct, money, dateTime } from '../lib/format.js';
import { badge, change, state, demoBanner, saveBtn, loading, pageHead } from '../lib/ui.js';

const HOUR = { bmo: 'Before market open', amc: 'After market close', dmh: 'During market hours', unknown: 'Time not confirmed' };
const GUIDE = { raised: 'Raised', lowered: 'Lowered', maintained: 'Maintained', initiated: 'Initiated', withdrawn: 'Withdrawn', none: 'No guidance given' };

function vsEst(actual, est, fmt) {
  if (actual == null) return [h('td', null, 'Not reported'), h('td', null, est == null ? 'No estimate' : fmt(est)), h('td', null, '—')];
  if (est == null) return [h('td', null, fmt(actual)), h('td', null, 'No reliable estimate'), h('td', null, '—')];
  const diff = ((actual - est) / Math.abs(est)) * 100;
  const word = Math.abs(diff) < 0.5 ? 'In line' : diff > 0 ? 'Above' : 'Below';
  return [h('td', null, fmt(actual)), h('td', null, fmt(est)), h('td', null, h('span', { class: `bm ${word === 'Above' ? 'up' : word === 'Below' ? 'down' : 'flat'}` }, `${word} by ${num(Math.abs(diff), 1)}%`))];
}

function reportCard(r, sectors, estSrc) {
  const f = r.figures || {};
  const sector = sectors.find((s) => s.id === r.sector)?.name;
  const links = Object.entries({ release: 'Earnings release', filing: 'SEC filing', presentation: 'Presentation', transcript: 'Call transcript' })
    .filter(([k]) => r.links?.[k]).map(([k, l]) => h('li', null, h('a', { href: r.links[k], target: '_blank', rel: 'noopener noreferrer' }, icon('doc', { size: 16 }), l, icon('external', { size: 14 }))));
  return h('article', { class: 'card er', 'aria-labelledby': `er-${r.ticker}` },
    h('div', { class: 'er-top' },
      h('div', null, h('h3', { id: `er-${r.ticker}` }, r.company), h('p', { class: 'muted small' }, [r.ticker, sector, r.period].filter(Boolean).join(' · '))),
      saveBtn('company', r.ticker, r.company)),
    h('p', { class: 'small' }, icon('clock', { size: 14 }), ` Reported ${dateTime(r.reportedAt, { tz: 'America/New_York', dateOnly: r.reportedDateOnly })} (${HOUR[r.hour] || HOUR.unknown}) `, r.dataType === 'demo' ? badge(r) : null),
    h('div', { class: 'tablewrap' }, h('table', { class: 'figs' },
      h('caption', null, `Company-reported results vs analyst consensus. Estimates: ${estSrc}.`),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Metric'), h('th', { scope: 'col' }, 'Reported'), h('th', { scope: 'col' }, 'Estimate'), h('th', { scope: 'col' }, 'vs estimate'))),
      h('tbody', null,
        f.revenue ? h('tr', null, h('th', { scope: 'row' }, 'Revenue'), vsEst(f.revenue.actual, f.revenue.estimate, (v) => money(v))) : null,
        f.eps ? h('tr', null, h('th', { scope: 'row' }, `EPS (${f.eps.basis || 'basis unknown'})`), vsEst(f.eps.actual, f.eps.estimate, (v) => '$' + num(v))) : null,
        f.grossMargin ? h('tr', null, h('th', { scope: 'row' }, 'Gross margin'), h('td', null, num(f.grossMargin.actual, 1) + '%'), h('td', { class: 'muted' }, f.grossMargin.prior != null ? `Year ago ${num(f.grossMargin.prior, 1)}%` : '—'), h('td', null, '—')) : null,
        f.fcf ? h('tr', null, h('th', { scope: 'row' }, 'Free cash flow'), h('td', null, money(f.fcf.actual)), h('td', { class: 'muted' }, f.fcf.prior != null ? `Year ago ${money(f.fcf.prior)}` : '—'), h('td', null, '—')) : null))),
    h('ul', { class: 'notes small' }, [f.revenue?.yoyPct != null ? `Revenue: ${pct(f.revenue.yoyPct, 1)} year over year${f.revenue.note ? '. ' + f.revenue.note : ''}` : f.revenue?.note ? `Revenue: ${f.revenue.note}` : null, f.eps?.gaap != null ? `GAAP EPS: $${num(f.eps.gaap)}. ${f.eps.gaapNote || ''}` : null, f.grossMargin?.note ? `Gross margin: ${f.grossMargin.note}` : null, f.fcf?.note ? `Free cash flow: ${f.fcf.note}` : null].filter(Boolean).map((x) => h('li', null, x))),
    r.guidance ? h('div', { class: 'guid' }, h('p', { class: 'mini-h' }, 'Guidance ', h('span', { class: `gchip g-${r.guidance.change}` }, GUIDE[r.guidance.change] || r.guidance.change)), h('p', null, r.guidance.text), h('p', { class: 'muted small' }, r.guidance.attribution)) : null,
    r.reaction ? h('div', { class: 'react' }, h('p', { class: 'mini-h' }, 'Market reaction'), h('p', null, change(r.reaction.pct, { label: 'Stock' }), ' ', h('span', { class: 'small' }, r.reaction.window)), h('p', { class: 'muted small' }, 'One window of price change. Other news the same day can also move the stock.')) : null,
    r.statements?.length ? h('div', { class: 'stmts' }, h('p', { class: 'mini-h' }, 'What was said'), h('ul', null, r.statements.map((s) => h('li', null,
      h('span', { class: `stype ${s.kind === 'company' ? 'primary' : 'commentary'}` }, s.kind === 'company' ? 'Company statement' : 'Analyst interpretation'),
      h('span', { class: 'muted small' }, ` ${s.speaker} · ${s.isQuote ? 'direct quote' : 'paraphrase'}`),
      h('p', null, s.isQuote ? `“${s.text}”` : s.text))))) : null,
    r.meaning ? h('div', { class: 'why' }, h('p', { class: 'mini-h' }, 'What it means'), h('p', null, r.meaning)) : h('p', { class: 'muted small' }, 'Guidance, margins, and commentary appear here once the daily briefing has reviewed the release.'),
    r.risks?.length ? h('div', null, h('p', { class: 'mini-h' }, 'Risks and weak spots'), h('ul', { class: 'bul' }, r.risks.map((x) => h('li', null, x)))) : null,
    r.questions?.length ? h('div', null, h('p', { class: 'mini-h' }, 'Questions to investigate'), h('ul', { class: 'bul' }, r.questions.map((x) => h('li', null, x)))) : null,
    links.length ? h('ul', { class: 'doclinks' }, links) : h('p', { class: 'muted small' }, r.linksNote || 'Original documents not linked yet.'));
}

const dayLabel = (d) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));

export async function render(root) {
  root.append(loading('Loading earnings'));
  const [e, sc, notes] = await Promise.all([loadData('earnings'), loadContent('sectors'), loadData('earnings-notes')]);
  root.replaceChildren(pageHead('Earnings', 'Who reported, how results compared with expectations, and what is coming up.'));
  if (e.error) { root.append(state('error', "Couldn't load earnings", `${e.error}. Check your connection and try again.`)); return; }
  const E = e.data, sectors = sc.data?.sectors || [];
  // Details researched by the daily briefing task (guidance, margins, statements, links) merge onto the calendar data.
  const N = notes.data?.notes || {};
  E.reported = (E.reported || []).map((r) => { const n = N[`${r.ticker}:${r.period}`] || N[r.ticker]; return n ? { ...r, ...n, figures: { ...r.figures, ...n.figures }, links: { ...r.links, ...n.links } } : r; });
  if (E.meta?.mode === 'demo') root.append(demoBanner(E.meta.message));
  else { const hl = fileHealth(E.meta); if (!hl.ok) root.append(state('error', 'Earnings data is out of date', `${hl.text}. Last update ${dateTime(E.meta.generatedAt)}.`)); }
  root.append(h('p', { class: 'note' }, icon('info', { size: 16 }), ' Beating or missing estimates does not by itself make a stock attractive or unattractive. Guidance, margins, and cash flow often matter more.'));

  const estSrc = E.estimateSource?.name || 'source unknown';
  root.append(h('section', { 'aria-labelledby': 'rep-h' }, h('h2', { id: 'rep-h', class: 'sec-h' }, 'Recently reported'),
    E.reported?.length ? E.reported.map((r) => reportCard(r, sectors, estSrc)) : state('empty', 'No large-company reports in the past 2 days', 'Earnings cluster in a few busy weeks each quarter. The free calendar can also miss a company, so check the daily briefing.')));

  const upItem = (u) => h('li', null,
    h('div', null, h('p', { class: 'up-co' }, u.company), h('p', { class: 'muted small' }, `${u.ticker} · ${HOUR[u.hour] || HOUR.unknown}`)),
    h('div', { class: 'up-est small' }, u.epsEstimate == null ? h('span', { class: 'muted' }, 'No estimate available') : [h('span', null, `EPS est. $${num(u.epsEstimate)}`), u.revenueEstimate ? h('span', null, `Rev. est. ${money(u.revenueEstimate)}`) : null]),
    saveBtn('company', u.ticker, u.company));
  const byDate = new Map();
  for (const u of E.upcoming || []) { if (!byDate.has(u.date)) byDate.set(u.date, []); byDate.get(u.date).push(u); }
  root.append(h('section', { class: 'card', 'aria-labelledby': 'up-h' }, h('h2', { id: 'up-h' }, 'Upcoming'),
    h('p', { class: 'sec-sub' }, `Dates as published by the data provider, in U.S. Eastern Time. Companies can change dates. Estimates: ${estSrc}.`),
    byDate.size ? [...byDate].map(([d, list]) => h('div', { class: 'update' },
      h('h3', null, dayLabel(d)),
      h('ul', { class: 'uplist' }, list.map(upItem)))) : state('empty', 'No large companies listed for the next 7 days', 'The free calendar can miss companies, so this does not mean nobody is reporting.'),
    E.meta?.note ? h('p', { class: 'muted small' }, E.meta.note) : null));

  if (E.unconfirmed?.length) root.append(h('section', { class: 'card', 'aria-labelledby': 'unc-h' }, h('h2', { id: 'unc-h' }, 'Listed date passed, no results yet'),
    h('p', { class: 'sec-sub' }, 'The data provider has no results for these companies. It may have the wrong date or be running late, so check the company before relying on it.'),
    h('ul', { class: 'uplist' }, E.unconfirmed.map((u) => h('li', null,
      h('div', null, h('p', { class: 'up-co' }, u.company), h('p', { class: 'muted small' }, `${u.ticker} · listed for ${dayLabel(u.date)}`)),
      saveBtn('company', u.ticker, u.company))))));
}
