import { h, icon } from '../lib/dom.js';
import { loadData } from '../lib/data.js';
import * as store from '../lib/store.js';
import { state } from '../lib/ui.js';

// One multiple-choice question with instant explanation.
export function question(q, key, idx) {
  const saved = store.quiz.get(key);
  const box = h('fieldset', { class: 'q' }, h('legend', null, h('span', { class: 'q-n' }, `${idx + 1}`), q.q));
  const fb = h('div', { class: 'q-fb', 'aria-live': 'polite' });
  const btns = q.choices.map((c, i) => h('button', { type: 'button', class: 'choice', onclick: () => pick(i) }, h('span', null, c)));
  function pick(i, silent) {
    btns.forEach((b, j) => {
      b.disabled = true;
      b.classList.toggle('right', j === q.answer);
      b.classList.toggle('wrong', j === i && i !== q.answer);
      if (j === q.answer) b.prepend(icon('check', { size: 16, label: 'Correct answer' }));
      else if (j === i) b.prepend(icon('x', { size: 16, label: 'Your answer' }));
    });
    const ok = i === q.answer;
    fb.replaceChildren(h('p', { class: ok ? 'fb-ok' : 'fb-no' }, ok ? 'Correct. ' : 'Not quite. ', q.why),
      !ok && q.term && !silent ? h('p', { class: 'muted small' }, 'Added to your review queue. It comes back tomorrow.') : null,
      q.term ? h('a', { href: `#/learn/glossary/${q.term}` }, 'Review the term') : null);
    if (!silent) { store.quiz.set(key, i); if (!ok && q.term) store.review.missed(q.term); }
  }
  box.append(h('div', { class: 'choices' }, btns), fb);
  if (saved != null) pick(saved, true);
  return box;
}

export async function quizBlock({ compact } = {}) {
  const { data, error } = await loadData('quiz');
  const sec = h('section', { class: 'card quiz', 'aria-labelledby': 'quiz-h' },
    h('h2', { id: 'quiz-h' }, 'Daily knowledge check'));
  if (error || !data?.questions?.length) { sec.append(state('empty', 'No knowledge check today', 'It appears once the daily briefing is generated.')); return sec; }
  if (data.meta?.mode === 'demo') sec.append(h('p', { class: 'sec-sub' }, 'Questions are based on the sample briefing.'));
  data.questions.forEach((q, i) => sec.append(question(q, `${data.date}:${i}`, i)));
  return sec;
}
