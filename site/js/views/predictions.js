import { h, icon } from '../lib/dom.js';
import * as store from '../lib/store.js';
import { loadData } from '../lib/data.js';
import { num, dateTime, plural } from '../lib/format.js';
import { state, pageHead } from '../lib/ui.js';

const CONF = { low: 'Low', medium: 'Medium', high: 'High' };
const OUT = { right: 'Right', wrong: 'Wrong', mixed: 'Mixed' };
const fmtVal = (i, v) => (i.unit === 'percent' ? num(v) + '%' : num(v));

async function indicators() { const { data } = await loadData('market'); return data?.indicators || []; }

// The form, used on Today (compact) and on the log page.
export async function predictionForm({ compact, onSaved } = {}) {
  const inds = await indicators();
  const text = h('textarea', { rows: '2', id: compact ? 'pred-today' : 'pred-text', placeholder: 'e.g. Tech keeps lagging the S&P 500 this week', 'aria-label': 'Your prediction' });
  const why = h('textarea', { rows: '2', placeholder: 'Why do you think so? (optional)', 'aria-label': 'Your reasoning' });
  const track = h('select', { 'aria-label': 'Number to track (optional)' }, h('option', { value: '' }, 'No number to track'),
    inds.filter((i) => i.dataType !== 'demo').map((i) => h('option', { value: i.id }, i.label)));
  const conf = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Confidence' });
  let c = 'medium';
  const paint = () => conf.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.c === c)));
  Object.entries(CONF).forEach(([k, l]) => conf.append(h('button', { type: 'button', role: 'radio', 'data-c': k, onclick: () => { c = k; paint(); } }, l)));
  paint();
  const msg = h('p', { class: 'small', 'aria-live': 'polite' });
  const save = h('button', { type: 'button', class: 'btn', onclick: () => {
    const v = text.value.trim();
    if (!v) { msg.textContent = 'Write your call first.'; text.focus(); return; }
    const ind = inds.find((i) => i.id === track.value);
    store.predictions.add({ text: v, why: why.value.trim() || null, confidence: c, days: 7,
      track: ind ? { id: ind.id, label: ind.label, start: ind.value, startAsOf: ind.asOf, unit: ind.unit } : null });
    text.value = ''; why.value = ''; track.value = '';
    msg.textContent = 'Saved. You will be asked to check it in 7 days.';
    onSaved?.();
  } }, 'Save prediction');
  return h('div', { class: 'pform' }, text, compact ? null : why, h('div', { class: 'prow' }, h('label', { class: 'small muted' }, 'Confidence'), conf),
    h('div', { class: 'prow' }, track), h('div', { class: 'row-actions' }, save, msg));
}

function resolver(p, inds, redraw) {
  const cur = p.track ? inds.find((i) => i.id === p.track.id) : null;
  const lesson = h('textarea', { rows: '2', placeholder: 'What did this teach you about your reasoning?', 'aria-label': 'What you learned' });
  const pick = (o) => { store.predictions.resolve(p.id, o, lesson.value.trim() || null, cur ? { value: cur.value, asOf: cur.asOf } : null); redraw(); };
  return h('div', { class: 'resolve' },
    cur ? h('p', { class: 'small' }, `${p.track.label}: ${fmtVal(p.track, p.track.start)} when you wrote this → ${fmtVal(cur, cur.value)} as of ${dateTime(cur.asOf)}.`) : null,
    lesson,
    h('div', { class: 'row-actions' }, Object.entries(OUT).map(([k, l]) => h('button', { type: 'button', class: k === 'right' ? 'btn' : 'btn ghost', onclick: () => pick(k) }, l))));
}

function item(p, inds, redraw) {
  const due = !p.outcome && p.checkOn <= store.localDay();
  return h('li', { class: `pred${due ? ' is-due' : ''}` },
    h('div', { class: 'pred-top' },
      h('span', { class: 'muted small' }, `${dateTime(p.made, { dateOnly: true })} · ${CONF[p.confidence]} confidence`),
      p.outcome ? h('span', { class: `gchip o-${p.outcome}` }, OUT[p.outcome]) : h('span', { class: 'gchip' }, due ? 'Check now' : `Check ${new Date(p.checkOn + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)),
    h('p', { class: 'pred-text' }, p.text),
    p.why ? h('p', { class: 'small muted' }, `Reasoning: ${p.why}`) : null,
    p.outcome && p.track && p.endValue ? h('p', { class: 'small' }, `${p.track.label}: ${fmtVal(p.track, p.track.start)} → ${fmtVal(p.track, p.endValue.value)}`) : null,
    p.lesson ? h('p', { class: 'small' }, h('b', null, 'Lesson: '), p.lesson) : null,
    due ? resolver(p, inds, redraw) : null,
    h('button', { type: 'button', class: 'linkbtn', onclick: () => { store.predictions.remove(p.id); redraw(); } }, 'Delete'));
}

function stats(all) {
  const done = all.filter((p) => p.outcome);
  if (done.length < 1) return null;
  const rows = Object.keys(CONF).map((k) => { const s = done.filter((p) => p.confidence === k); const r = s.filter((p) => p.outcome === 'right').length; return [k, s.length, r]; }).filter((x) => x[1]);
  return h('section', { class: 'card' }, h('h2', null, 'Your track record'),
    h('p', { class: 'sec-sub' }, 'If your high-confidence calls are not right more often than your low-confidence ones, your confidence is not telling you much yet.'),
    h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Confidence'), h('th', { scope: 'col' }, 'Checked'), h('th', { scope: 'col' }, 'Right'))),
      h('tbody', null, rows.map(([k, n, r]) => h('tr', null, h('th', { scope: 'row' }, CONF[k]), h('td', null, n), h('td', null, `${r} (${Math.round((r / n) * 100)}%)`))))),
    h('p', { class: 'muted small' }, `${plural(done.length, 'call', 'calls')} checked. Small samples say little; look again after 20 or more.`));
}

export function dueCard() {
  const due = store.predictions.due();
  if (!due.length) return null;
  return h('a', { class: 'navcard due', href: '#/learn/predictions' }, icon('clock', { size: 22 }),
    h('span', null, h('b', null, `${plural(due.length, 'prediction', 'predictions')} ready to check`), h('span', { class: 'muted small' }, 'A week has passed. Were you right, and why?')), icon('chevron', { size: 16 }));
}

export async function render(root) {
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'),
    pageHead('Prediction log', 'Write a one-line call, check it a week later, and note what you learned. Stored only on this device.'));
  const inds = await indicators();
  const list = h('div');
  const redraw = () => {
    const all = store.predictions.all();
    const due = all.filter((p) => !p.outcome && p.checkOn <= store.localDay());
    const open = all.filter((p) => !p.outcome && p.checkOn > store.localDay());
    const done = all.filter((p) => p.outcome);
    const sec = (title, items) => items.length ? h('section', { class: 'card' }, h('h2', null, title), h('ul', { class: 'preds' }, items.map((p) => item(p, inds, redraw)))) : null;
    list.replaceChildren(...[sec('Ready to check', due), sec('Waiting', open), stats(all), sec('Checked', done)].filter(Boolean));
    if (!all.length) list.replaceChildren(state('empty', 'No predictions yet', 'Make your first call above. A good one is specific and checkable, like "the 10-year yield ends the week above 4.9%."'));
  };
  root.append(h('section', { class: 'card' }, h('h2', null, 'New prediction'), await predictionForm({ onSaved: redraw })), list);
  redraw();
}
