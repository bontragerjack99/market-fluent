import { h, icon } from '../lib/dom.js';
import * as store from '../lib/store.js';
import { getTerm } from '../lib/terms.js';
import { state, pageHead } from '../lib/ui.js';
import { plural } from '../lib/format.js';

// Compact entry point used on Today and the Learn hub.
export function reviewCard() {
  const due = store.review.due().filter((r) => getTerm(r.id));
  if (!due.length) return null;
  return h('a', { class: 'navcard due', href: '#/learn/review' }, icon('refresh', { size: 22 }),
    h('span', null, h('b', null, `${plural(due.length, 'term', 'terms')} to review`), h('span', { class: 'muted small' }, 'Terms you missed on a quiz, back for another look')), icon('chevron', { size: 16 }));
}

export function render(root) {
  root.append(h('a', { class: 'back', href: '#/learn' }, icon('back', { size: 16 }), 'Learn'),
    pageHead('Review', 'Terms you missed come back after 1 day, then 3, 7, 14, and 30 days as you recall them. Miss one and it starts over.'));
  const host = h('div', { class: 'review' });
  root.append(host);
  const next = () => {
    const due = store.review.due().filter((r) => getTerm(r.id));
    if (!due.length) {
      const up = store.review.upcoming().sort((a, b) => (a.due < b.due ? -1 : 1));
      host.replaceChildren(state('empty', 'Nothing to review right now', up.length ? `Next review: ${getTerm(up[0].id)?.term || up[0].id} on ${new Date(up[0].due + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}. ${plural(up.length, 'term is', 'terms are')} scheduled.` : 'Miss a term on the daily knowledge check and it will show up here.'));
      return;
    }
    const r = due[0], t = getTerm(r.id);
    const answer = h('div', { class: 'fc-back', hidden: true },
      h('p', null, t.short), h('p', { class: 'def-ex' }, h('b', null, 'Example. '), t.example),
      h('p', { class: 'small muted' }, 'Did you know it before you looked?'),
      h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn', onclick: () => { store.review.grade(r.id, true); next(); } }, icon('check', { size: 16 }), 'I knew it'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { store.review.grade(r.id, false); next(); } }, 'Still fuzzy')));
    const reveal = h('button', { type: 'button', class: 'btn ghost', onclick: () => { answer.hidden = false; reveal.remove(); answer.querySelector('.btn').focus(); } }, 'Show definition');
    host.replaceChildren(h('section', { class: 'card flash', 'aria-live': 'polite' },
      h('p', { class: 'muted small' }, `${due.length} left · step ${r.box + 1} of 5`),
      h('h2', { class: 'fc-term' }, t.term),
      h('p', { class: 'muted' }, 'Say what it means, with an example, then check.'),
      reveal, answer));
  };
  next();
}
