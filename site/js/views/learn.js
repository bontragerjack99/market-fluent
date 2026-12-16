import { h, icon } from '../lib/dom.js';
import { loadContent, loadData } from '../lib/data.js';
import { dateTime, plural } from '../lib/format.js';
import * as store from '../lib/store.js';
import { allTerms, getTerm, rich } from '../lib/terms.js';
import { state, saveBtn, pageHead, loading } from '../lib/ui.js';
import { quizBlock, question } from './quiz.js';
import { reviewCard } from './review.js';
import { dueCard } from './predictions.js';

export async function render(root, [sub, id]) {
  if (sub === 'lesson') return lesson(root, id);
  if (sub === 'glossary') return glossary(root, id);
  if (sub === 'saved') return saved(root);
  if (sub === 'reading') return readingList(root, id);
  if (sub === 'journal') return journalView(root);
  if (sub === 'review') return (await import('./review.js')).render(root);
  if (sub === 'predictions') return (await import('./predictions.js')).render(root);
  return hub(root);
}

async function hub(root) {
  root.append(loading());
  const { data } = await loadContent('lessons');
  const L = data?.lessons || [];
  const done = L.filter((l) => store.lessons.done(l.id)).length;
  root.replaceChildren(pageHead('Learn', 'Short lessons, a daily check, the glossary, and your own notes.'));
  const dues = [dueCard(), reviewCard()].filter(Boolean);
  if (dues.length) root.append(h('div', { class: 'navcards' }, dues));
  root.append(await quizBlock());
  root.append(h('section', { class: 'card', 'aria-labelledby': 'les-h' },
    h('h2', { id: 'les-h' }, 'Teach me this'),
    h('p', { class: 'sec-sub' }, `${done} of ${plural(L.length, 'lesson', 'lessons')} completed. Each has a worked example and a quick check.`),
    h('ul', { class: 'lessons' }, L.map((l) => h('li', null, h('a', { href: `#/learn/lesson/${l.id}` },
      h('span', { class: `ldot${store.lessons.done(l.id) ? ' done' : ''}`, 'aria-label': store.lessons.done(l.id) ? 'Completed' : 'Not completed', role: 'img' }, store.lessons.done(l.id) ? icon('check', { size: 14 }) : null),
      h('span', { class: 'l-title' }, l.title), h('span', { class: 'muted small' }, `${l.minutes} min`), icon('chevron', { size: 16 })))))));
  const rl = (await loadData('reading-lessons')).data?.lessons || [];
  const nav = (href, ic, title, text) => h('a', { class: 'navcard', href }, icon(ic, { size: 22 }), h('span', null, h('b', null, title), h('span', { class: 'muted small' }, text)), icon('chevron', { size: 16 }));
  root.append(h('div', { class: 'navcards' },
    rl.length ? nav('#/learn/reading', 'markets', 'Reading the market', `${plural(rl.length, 'lesson', 'lessons')} on interpreting real moves`) : null,
    nav('#/learn/glossary', 'search', 'Glossary', `${allTerms().length} terms${newCount() ? `, ${newCount()} new this week` : ' with examples'}`),
    nav('#/learn/predictions', 'markets', 'Prediction log', `${plural(store.predictions.all().length, 'call', 'calls')} so far`),
    nav('#/learn/review', 'refresh', 'Review', `${plural(Object.keys(store.review.all()).length, 'term', 'terms')} in your queue`),
    nav('#/learn/saved', 'bookmark', 'Watchlist', `${plural(store.watch.all().length, 'saved item', 'saved items')}`),
    nav('#/learn/journal', 'pen', 'Learning journal', `${plural(store.journal.all().length, 'note', 'notes')}, kept on this device`)));
}

const isNew = (t) => t.addedOn && (Date.now() - new Date(t.addedOn + 'T12:00').getTime()) / 864e5 <= 7;
const newCount = () => allTerms().filter(isNew).length;

async function lesson(root, id) {
  const { data } = await loadContent('lessons');
  const l = data?.lessons.find((x) => x.id === id);
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'));
  if (!l) { root.append(state('empty', 'Lesson not found')); return; }
  root.append(h('header', { class: 'page-head' }, h('h1', null, l.title), h('p', { class: 'lede' }, `${l.minutes}-minute lesson`)));
  root.append(h('section', { class: 'prose' }, l.body.map((p) => rich(p))));
  root.append(h('section', { class: 'card example' }, h('h2', null, l.example.title), h('p', null, l.example.text)));
  if (l.terms?.length) root.append(h('section', { class: 'card' }, h('h2', null, 'Terms in this lesson'),
    h('ul', { class: 'chips' }, l.terms.map(getTerm).filter(Boolean).map((t) => h('li', null, h('a', { href: `#/learn/glossary/${t.id}` }, t.term))))));
  const qs = h('section', { class: 'card quiz', 'aria-labelledby': 'lq-h' }, h('h2', { id: 'lq-h' }, 'Quick check'));
  l.check.forEach((q, i) => qs.append(question(q, `lesson:${l.id}:${i}`, i)));
  const doneBtn = h('button', { type: 'button', class: 'btn', onclick: () => { store.lessons.mark(l.id); doneBtn.replaceChildren(icon('check', { size: 16 }), 'Completed'); doneBtn.disabled = true; } },
    store.lessons.done(l.id) ? [icon('check', { size: 16 }), 'Completed'] : 'Mark lesson complete');
  if (store.lessons.done(l.id)) doneBtn.disabled = true;
  root.append(qs, h('div', { class: 'row-actions' }, doneBtn, saveBtn('topic', `lesson:${l.id}`, l.title)));
}

function glossary(root, id) {
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'), pageHead('Glossary', 'Plain-language definitions with an example for each.'));
  const input = h('input', { type: 'search', id: 'gq', placeholder: 'Search terms', autocomplete: 'off', 'aria-label': 'Search glossary' });
  const list = h('div', { class: 'gloss' });
  const terms = allTerms().sort((a, b) => a.term.localeCompare(b.term));
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const hits = terms.filter((t) => !q || t.term.toLowerCase().includes(q) || t.short.toLowerCase().includes(q));
    list.replaceChildren(...(hits.length ? hits.map((t) => entry(t, t.id === id)) : [state('empty', 'No matching terms', 'Try a shorter word.')]));
  };
  input.addEventListener('input', draw);
  root.append(h('div', { class: 'searchbox' }, icon('search', { size: 18 }), input), list);
  draw();
  if (id) requestAnimationFrame(() => document.getElementById(`g-${id}`)?.scrollIntoView({ block: 'start' }));
}

function entry(t, open) {
  return h('details', { class: 'gentry', id: `g-${t.id}`, open: open || null },
    h('summary', null, h('span', { class: 'g-term' }, t.term, isNew(t) ? h('span', { class: 'badge t-live', title: `Added ${t.addedOn} from the daily briefing` }, 'New') : null), h('span', { class: 'g-short' }, t.short)),
    h('div', { class: 'g-body' }, h('p', null, t.long), h('p', { class: 'def-ex' }, h('b', null, 'Example. '), t.example),
      t.related?.length ? h('p', { class: 'small' }, 'Related: ', t.related.map(getTerm).filter(Boolean).map((r, i) => [i ? ', ' : '', h('a', { href: `#/learn/glossary/${r.id}` }, r.term)])) : null,
      t.addedOn ? h('p', { class: 'muted small' }, `Added ${new Date(t.addedOn + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} from the daily briefing.`) : null,
      saveBtn('term', t.id, t.term)));
}

async function readingList(root, id) {
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'),
    pageHead('Reading the market', 'Conclusions the data seems to suggest, why they go too far, and how to test them. Added from the daily briefing.'));
  const { data, error } = await loadData('reading-lessons');
  const L = [...(data?.lessons || [])].sort((a, b) => b.date.localeCompare(a.date));
  if (error || !L.length) { root.append(state('empty', 'No reading lessons yet', 'They appear in the briefing on days with a good example.')); return; }
  const { readingCard } = await import('./today.js');
  for (const l of L) root.append(h('p', { class: 'muted small', id: `r-${l.id}` }, new Date(l.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })), readingCard(l, { full: true }));
  if (id) requestAnimationFrame(() => document.getElementById(`r-${id}`)?.scrollIntoView({ block: 'start' }));
}

function saved(root) {
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'), pageHead('Watchlist', 'Terms, companies, sectors, and topics you saved. Stored only on this device.'));
  const W = store.watch.all();
  if (!W.length) { root.append(state('empty', 'Nothing saved yet', 'Use the Save button on terms, sectors, companies, and lessons to collect them here.')); return; }
  const KINDS = [['term', 'Terms'], ['company', 'Companies'], ['sector', 'Sectors'], ['topic', 'Topics']];
  const link = (w) => w.kind === 'term' ? `#/learn/glossary/${w.id}` : w.kind === 'sector' ? `#/sector/${w.id}` : w.kind === 'topic' && w.id.startsWith('lesson:') ? `#/learn/lesson/${w.id.slice(7)}` : null;
  for (const [k, title] of KINDS) {
    const items = W.filter((w) => w.kind === k);
    if (!items.length) continue;
    root.append(h('section', { class: 'card' }, h('h2', null, title), h('ul', { class: 'wlist' }, items.map((w) => h('li', null,
      link(w) ? h('a', { href: link(w) }, w.label) : h('span', null, w.label), h('span', { class: 'muted small' }, `Saved ${dateTime(w.addedAt, { dateOnly: true })}`), saveBtn(w.kind, w.id, w.label))))));
  }
}

async function journalView(root) {
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'), pageHead('Learning journal', 'Write what you learned or what confused you. Notes stay on this device.'));
  const { data } = await loadData('briefing');
  const ta = h('textarea', { id: 'jt', rows: '4', placeholder: 'What did today teach you? What would you research next?', 'aria-label': 'New journal note' });
  const add = h('button', { type: 'button', class: 'btn', onclick: () => {
    const v = ta.value.trim(); if (!v) { ta.focus(); return; }
    store.journal.add(v, data?.headline ? `Briefing: ${data.headline}` : null); ta.value = ''; draw();
  } }, 'Save note');
  const exp = h('button', { type: 'button', class: 'btn ghost', onclick: () => {
    const a = h('a', { href: URL.createObjectURL(new Blob([store.exportAll()], { type: 'application/json' })), download: `market-fluent-notes-${new Date().toISOString().slice(0, 10)}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } }, 'Export backup');
  const list = h('ul', { class: 'jlist' });
  const draw = () => {
    const J = store.journal.all();
    list.replaceChildren(...(J.length ? J.map((j) => h('li', null, h('p', { class: 'muted small' }, dateTime(j.at)), h('p', { class: 'j-text' }, j.text), j.context ? h('p', { class: 'muted small' }, j.context) : null,
      h('button', { type: 'button', class: 'linkbtn', onclick: () => { store.journal.remove(j.id); draw(); } }, 'Delete'))) : [state('empty', 'No notes yet', 'Your first note will appear here.')]));
  };
  root.append(h('section', { class: 'card' }, ta, h('div', { class: 'row-actions' }, add, exp)), list);
  draw();
}
