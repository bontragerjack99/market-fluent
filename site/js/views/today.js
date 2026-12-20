import { h, icon } from '../lib/dom.js';
import { loadData, fileHealth } from '../lib/data.js';
import { dateTime, dateOnly, pct, bp, num } from '../lib/format.js';
import { marketStatus } from '../lib/market-hours.js';
import { rich, getTerm } from '../lib/terms.js';
import { badge, change, sourceLine, state, demoBanner, saveBtn, loading } from '../lib/ui.js';
import { quizBlock } from './quiz.js';
import { reviewCard } from './review.js';
import { dueCard, predictionForm } from './predictions.js';
import * as store from '../lib/store.js';

const CONF = {
  'well-supported': { label: 'Well supported', cls: 'c-strong', help: 'Timing, primary sources, and related markets line up.' },
  uncertain: { label: 'Uncertain', cls: 'c-mid', help: 'Plausible, but other explanations fit the evidence too.' },
  disputed: { label: 'Disputed', cls: 'c-weak', help: 'Credible sources disagree, or evidence points different ways.' },
};

export function statusStrip(now = new Date()) {
  const s = marketStatus(now);
  return h('div', { class: `mstatus ms-${s.state}`, role: 'status' },
    h('span', { class: 'dot', 'aria-hidden': 'true' }),
    h('div', null, h('p', { class: 'ms-label' }, s.label), h('p', { class: 'ms-detail' }, s.detail)));
}

// "Mon, Dec 14" for the session a value comes from, in New York time.
export const closeDate = (iso) => (iso ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso)) : 'date unknown');

export function quoteTile(ind) {
  const fmtChg = ind.changeKind === 'bp' ? bp : ind.changeKind === 'abs' ? (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v)) : pct;
  const val = ind.unit === 'percent' ? num(ind.value) + '%' : ind.unit === 'percentage points' ? num(ind.value) + ' pts' : num(ind.value, ind.decimals ?? 2);
  return h('a', { class: 'tile', href: '#/markets' },
    h('span', { class: 'tile-label' }, ind.label),
    h('span', { class: 'tile-val' }, val),
    change(ind.change, { fmt: fmtChg, label: ind.label }),
    h('span', { class: 'tile-foot' }, badge(ind), h('span', { class: 'tile-date' }, ind.dataType === 'demo' ? '' : closeDate(ind.asOf))));
}

function layer(label, text, cls) {
  return h('div', { class: `layer ${cls}` }, h('p', { class: 'layer-label' }, label), h('p', null, text));
}

function takeaway(t, srcMap) {
  const c = CONF[t.confidence] || CONF.uncertain;
  const srcs = (t.sources || []).map((id) => srcMap.get(id)).filter(Boolean);
  return h('article', { class: 'take card', 'aria-labelledby': `tk-${t.id}` },
    h('div', { class: 'take-top' },
      h('span', { class: `conf ${c.cls}`, title: c.help }, h('span', { class: 'conf-bars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), c.label)),
    h('h3', { id: `tk-${t.id}` }, t.title),
    h('div', { class: 'layers' },
      layer('What the source reported', t.reported, 'l-rep'),
      layer('What the market did', t.marketDid, 'l-mkt'),
      layer('The possible link', t.relationship, 'l-link'),
      layer('What remains uncertain', t.uncertain, 'l-unc')),
    t.counterpoints?.length ? h('div', { class: 'counter' }, h('p', { class: 'mini-h' }, 'Counterpoints'), h('ul', null, t.counterpoints.map((x) => h('li', null, x)))) : null,
    t.wouldChange ? h('p', { class: 'would' }, h('b', null, 'What would change this view: '), t.wouldChange) : null,
    t.whyMatters ? h('div', { class: 'why' }, h('p', { class: 'mini-h' }, 'Why this matters'), h('p', null, t.whyMatters)) : null,
    srcs.length ? h('details', { class: 'srcs' }, h('summary', null, `Sources (${srcs.length})`), h('ul', null, srcs.map(sourceLine))) : h('p', { class: 'muted small' }, 'No source attached to this takeaway.'),
    t.learn ? h('a', { class: 'teach', href: `#/learn/lesson/${t.learn}` }, icon('learn', { size: 18 }), 'Teach me this', icon('chevron', { size: 16 })) : null);
}

async function callCard() {
  const today = store.predictions.all().find((p) => store.localDay(new Date(p.made)) === store.localDay());
  if (today) return h('a', { class: 'callmade', href: '#/learn/predictions' }, icon('check', { size: 16 }), h('span', null, h('b', null, "Today's call: "), today.text));
  const body = h('div');
  const d = h('details', { class: 'card call' }, h('summary', null, h('span', null, h('b', null, 'Make your call first'), h('span', { class: 'muted small' }, 'One line on what you expect this week, before you read the briefing.')), icon('chevron', { size: 16 })), body);
  d.addEventListener('toggle', async () => { if (d.open && !body.firstChild) body.append(await predictionForm({ compact: true, onSaved: () => setTimeout(async () => d.replaceWith(await callCard()), 900) })); }, { once: false });
  return d;
}

// Occasional "Reading the market" lesson: a tempting conclusion from the data, why it goes
// too far, and how to test it properly. Written by the daily task on days with a good example.
const nyDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso));
export function readingCard(l, { full } = {}) {
  return h('section', { class: 'card reading', 'aria-labelledby': `rl-${l.id}` },
    h('p', { class: 'mini-h' }, icon('learn', { size: 16 }), 'Reading the market'),
    h('h2', { id: `rl-${l.id}` }, l.title),
    l.prompt ? h('p', { class: 'small muted' }, l.prompt) : null,
    h('blockquote', { class: 'rl-claim' }, h('p', { class: 'layer-label' }, 'The tempting read'), h('p', null, l.claim)),
    h('div', null, h('p', { class: 'mini-h' }, 'Why it goes too far'),
      h('ol', { class: 'rl-why' }, (l.why || []).map((w) => h('li', null, h('b', null, w.point), ' ', w.explain)))),
    l.betterChecks?.length ? h('div', null, h('p', { class: 'mini-h' }, 'How to test it properly'), h('ul', { class: 'bul' }, l.betterChecks.map((c) => h('li', null, c)))) : null,
    l.rule ? h('div', { class: 'why' }, h('p', { class: 'mini-h' }, 'Rule of thumb'), h('p', null, l.rule)) : null,
    l.terms?.length ? h('ul', { class: 'chips' }, l.terms.map(getTerm).filter(Boolean).map((t) => h('li', null, h('a', { href: `#/learn/glossary/${t.id}` }, t.term)))) : null,
    full ? null : h('a', { class: 'more', href: '#/learn/reading' }, 'All reading lessons', icon('chevron', { size: 16 })));
}

export async function render(root) {
  root.append(loading('Loading briefing'));
  const [b, m, rl] = await Promise.all([loadData('briefing'), loadData('market'), loadData('reading-lessons')]);
  root.replaceChildren();
  const now = new Date();
  root.append(h('p', { class: 'kicker-date' }, dateOnly(now.toISOString())));

  if (b.error) {
    root.append(statusStrip(now), state('error', "Couldn't load today's briefing", `The briefing file didn't load (${b.error}). If you're offline, reopen the app when you're back online.`, h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Try again')));
    return;
  }
  const dues = [dueCard(), reviewCard()].filter(Boolean);
  if (dues.length) root.append(h('div', { class: 'navcards' }, dues));
  root.append(await callCard());
  const B = b.data, meta = B.meta || {};
  const ahead = meta.kind === 'week-ahead';
  const health = fileHealth(meta, now);
  root.append(
    h('header', { class: 'brief-head' },
      ahead ? h('p', { class: 'brief-kind' }, 'Week ahead') : null,
      h('h1', null, B.headline),
      h('p', { class: 'brief-meta' }, icon('clock', { size: 15 }),
        `Briefing generated ${dateTime(meta.generatedAt)}. Covers ${dateTime(meta.coversFrom)} to ${dateTime(meta.coversTo)}.`)),
  );
  if (meta.mode === 'demo') root.append(demoBanner(meta.message));
  else if (!health.ok) root.append(state('error', "Today's briefing hasn't arrived yet", `${health.text}. You're seeing the last successful briefing, from ${dateTime(meta.generatedAt)}.`));
  root.append(statusStrip(now));

  if (m.data?.indicators) {
    const pick = ['spx', 'us10y', 'wti', 'vix'];
    const tiles = pick.map((id) => m.data.indicators.find((i) => i.id === id)).filter(Boolean);
    root.append(h('section', { class: 'snap', 'aria-label': 'Market snapshot' },
      h('div', { class: 'tiles' }, tiles.map(quoteTile)),
      tiles.some((t) => t.asOf?.slice(0, 10) !== tiles[0].asOf?.slice(0, 10)) && tiles.every((t) => t.dataType !== 'demo') ? h('p', { class: 'muted small' }, 'These values come from different sessions because sources publish on different schedules. Check each date.') : null,
      h('a', { class: 'more', href: '#/markets' }, 'All markets and sectors', icon('chevron', { size: 16 }))));
  }

  root.append(h('section', { class: 'summary', 'aria-label': 'Summary' }, (B.summary || []).map((p) => rich(p))));

  if (B.byAsset?.length) root.append(h('section', { class: 'card across', 'aria-labelledby': 'across-h' },
    h('h2', { id: 'across-h' }, 'Across markets'),
    h('dl', null, B.byAsset.map((a) => [h('dt', null, a.asset), h('dd', null, a.text)]))));

  const srcMap = new Map((B.sources || []).map((s) => [s.id, s]));
  if (!ahead || B.takeaways?.length) root.append(h('section', { 'aria-labelledby': 'tk-h', class: 'takes' },
    h('h2', { id: 'tk-h', class: 'sec-h' }, 'Key takeaways'),
    h('p', { class: 'sec-sub' }, 'Each claim separates what was reported, what markets did, how they might connect, and what is still unknown.'),
    (B.takeaways || []).length ? B.takeaways.map((t) => takeaway(t, srcMap)) : state('empty', 'No major takeaways today', 'Quiet sessions happen. Check the dashboard for the numbers.')));

  const lessonToday = B.meta?.generatedAt && (rl.data?.lessons || []).find((l) => l.date === nyDay(B.meta.generatedAt));
  if (lessonToday) root.append(readingCard(lessonToday));

  if (B.watchNext?.length) root.append(h('section', { class: 'card watchnext', 'aria-labelledby': 'wn-h' },
    h('h2', { id: 'wn-h' }, ahead ? 'This week’s calendar' : 'What to watch next'),
    h('ul', null, B.watchNext.map((w) => h('li', null,
      h('p', { class: 'wn-when' }, dateTime(w.when)),
      h('p', { class: 'wn-event' }, w.event),
      h('p', { class: 'wn-why' }, w.why))))));

  root.append(await quizBlock({ compact: true }));

  if (B.sources?.length) root.append(h('section', { class: 'card', 'aria-labelledby': 'src-h' },
    h('h2', { id: 'src-h' }, 'All sources'),
    h('p', { class: 'sec-sub' }, 'Primary sources are official documents. Reporting comes from established publishers. Commentary is opinion or analysis.'),
    h('ul', { class: 'srclist' }, B.sources.map(sourceLine))));
}
