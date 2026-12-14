// Purposeful charts as HTML so labels stay readable and accessible on phones.
import { h } from './dom.js';
import { pts, dir } from './format.js';
import { caption } from './ui.js';

// Diverging bars around zero, e.g. sector return minus S&P 500 return.
export function divergingBars({ rows, fmt = pts, cap, label, onPick }) {
  const max = Math.max(0.5, ...rows.map((r) => Math.abs(r.value ?? 0)));
  const list = h('ol', { class: 'dbars', 'aria-label': label });
  for (const r of rows) {
    const v = r.value;
    const w = v == null ? 0 : (Math.abs(v) / max) * 50;
    const d = dir(v);
    const inner = [
      h('span', { class: 'dbar-label' }, r.label, r.sub ? h('small', null, r.sub) : null),
      h('span', { class: 'dbar-track', 'aria-hidden': 'true' },
        h('span', { class: `dbar-fill ${d}`, style: `width:${w}%;${v >= 0 ? 'left:50%' : `left:${50 - w}%`}` }),
        h('span', { class: 'dbar-zero' })),
      h('span', { class: `dbar-val ${d}` }, v == null ? 'n/a' : fmt(v)),
    ];
    list.append(h('li', null, onPick ? h('button', { type: 'button', class: 'dbar-row', onclick: () => onPick(r) }, inner) : h('div', { class: 'dbar-row' }, inner)));
  }
  return h('figure', { class: 'chart' }, list, cap ? caption(cap) : null);
}
