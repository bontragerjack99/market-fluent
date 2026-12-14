// Inline jargon: text like "the [[yield-curve|yield curve]] flattened" becomes an
// expandable definition right below the paragraph (no modal).
import { h, icon } from './dom.js';
import { loadContent, loadData } from './data.js';
import { saveBtn } from './ui.js';

let glossary = new Map();
export async function initTerms() {
  // Core terms ship with the app; the daily briefing adds new ones to data/glossary-added.json.
  const [{ data }, added] = await Promise.all([loadContent('glossary'), loadData('glossary-added')]);
  glossary = new Map((data?.terms || []).map((t) => [t.id, t]));
  for (const t of added.data?.terms || []) if (t?.id && !glossary.has(t.id)) glossary.set(t.id, { related: [], ...t });
  return glossary;
}
export const getTerm = (id) => glossary.get(id);
export const allTerms = () => [...glossary.values()];

let uid = 0;
export function rich(text, tag = 'p', cls) {
  const wrap = h('div', { class: 'rich' + (cls ? ' ' + cls : '') });
  const p = h(tag);
  wrap.append(p);
  const re = /\[\[([a-z0-9-]+)\|([^\]]+)\]\]/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    p.append(text.slice(last, m.index));
    const t = glossary.get(m[1]);
    if (!t) { p.append(m[2]); last = re.lastIndex; continue; }
    const pid = `def-${++uid}`;
    const btn = h('button', { type: 'button', class: 'term', 'aria-expanded': 'false', 'aria-controls': pid }, m[2]);
    btn.addEventListener('click', () => toggle(wrap, btn, t, pid));
    p.append(btn);
    last = re.lastIndex;
  }
  p.append(text.slice(last));
  return wrap;
}

function toggle(wrap, btn, t, pid) {
  const open = btn.getAttribute('aria-expanded') === 'true';
  wrap.querySelectorAll('.term[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  wrap.querySelector('.def')?.remove();
  if (open) return;
  btn.setAttribute('aria-expanded', 'true');
  wrap.append(defPanel(t, pid, () => { btn.setAttribute('aria-expanded', 'false'); btn.focus(); }));
}

export function defPanel(t, pid, onClose) {
  const panel = h('div', { class: 'def', id: pid, role: 'region', 'aria-label': `Definition: ${t.term}` },
    h('div', { class: 'def-in' },
      h('div', { class: 'def-top' }, h('p', { class: 'def-term' }, t.term),
        onClose ? h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Close definition', onclick: () => { panel.remove(); onClose(); } }, icon('x', { size: 16 })) : null),
      h('p', null, t.short),
      h('p', { class: 'def-ex' }, h('b', null, 'Example. '), t.example),
      h('div', { class: 'def-actions' }, h('a', { href: `#/learn/glossary/${t.id}` }, 'Full definition'), saveBtn('term', t.id, t.term))));
  return panel;
}
