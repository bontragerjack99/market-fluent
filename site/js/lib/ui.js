import { h, icon } from './dom.js';
import { freshness, TYPES } from './data.js';
import { dateTime, age, dir, pct } from './format.js';
import * as store from './store.js';

export function badge(item) {
  const f = item && item.label && item.tone ? item : freshness(item);
  return h('span', { class: `badge t-${f.tone}`, title: f.help }, f.label);
}

export function asOf(item, { prefix = 'As of' } = {}) {
  return h('span', { class: 'asof' }, `${prefix} ${dateTime(item?.asOf)}`);
}

export function change(v, { fmt = pct, label } = {}) {
  const d = dir(v);
  const words = { up: 'up', down: 'down', flat: 'unchanged' }[d];
  return h('span', { class: `chg ${d}`, 'aria-label': `${label ? label + ' ' : ''}${words} ${fmt(v)}` },
    icon(d === 'flat' ? 'flat' : d, { size: 14 }), h('span', { 'aria-hidden': 'true' }, fmt(v)));
}

const SRC_TYPES = {
  primary: { label: 'Primary source', cls: 'primary' },
  reporting: { label: 'Established reporting', cls: 'reporting' },
  commentary: { label: 'Commentary', cls: 'commentary' },
  data: { label: 'Data provider', cls: 'reporting' },
};
export function sourceLine(src) {
  const t = SRC_TYPES[src.type] || SRC_TYPES.reporting;
  const title = src.url && !src.illustrative
    ? h('a', { href: src.url, target: '_blank', rel: 'noopener noreferrer', class: 'src-title' }, src.title, icon('external', { size: 14 }))
    : h('span', { class: 'src-title' }, src.title);
  return h('li', { class: 'src' },
    h('div', { class: 'src-meta' },
      h('span', { class: `stype ${t.cls}` }, t.label),
      src.illustrative ? h('span', { class: 'badge t-demo', title: TYPES.demo.help }, 'Illustrative') : null),
    title,
    h('div', { class: 'src-sub' }, [src.publisher, src.publishedAt ? dateTime(src.publishedAt) : 'publication time unknown'].filter(Boolean).join(' · ')));
}

export function caption({ period, units, source, asOf: at, note }) {
  return h('figcaption', { class: 'cap' },
    h('span', null, h('b', null, 'Period '), period),
    h('span', null, h('b', null, 'Units '), units),
    h('span', null, h('b', null, 'Source '), source),
    h('span', null, h('b', null, 'As of '), at ? dateTime(at) : 'unknown'),
    note ? h('span', { class: 'cap-note' }, note) : null);
}

export function state(kind, title, text, action) {
  return h('div', { class: `state state-${kind}`, role: kind === 'error' ? 'alert' : 'status' },
    icon(kind === 'error' ? 'alert' : kind === 'empty' ? 'info' : 'clock', { size: 22 }),
    h('div', null, h('p', { class: 'state-title' }, title), text ? h('p', { class: 'state-text' }, text) : null, action || null));
}
export const loading = (label = 'Loading') => h('div', { class: 'skeleton', role: 'status', 'aria-label': label }, h('div'), h('div'), h('div'));

export function saveBtn(kind, id, labelText) {
  const b = h('button', { class: 'save', type: 'button' });
  const paint = () => {
    const on = store.watch.has(kind, id);
    b.setAttribute('aria-pressed', String(on));
    b.replaceChildren(icon(on ? 'check' : 'bookmark', { size: 16 }), h('span', null, on ? 'Saved' : 'Save'));
    b.setAttribute('aria-label', `${on ? 'Remove' : 'Save'} ${labelText} ${on ? 'from' : 'to'} your watchlist`);
  };
  b.addEventListener('click', () => { store.watch.toggle(kind, id, labelText); paint(); });
  paint();
  return b;
}

export function pageHead(title, sub, extra) {
  return h('header', { class: 'page-head' }, h('h1', null, title), sub ? h('p', { class: 'lede' }, sub) : null, extra || null);
}

export function card(title, body, { cls = '', id } = {}) {
  return h('section', { class: `card ${cls}`, id, 'aria-labelledby': id ? id + '-h' : null },
    title ? h('h2', { id: id ? id + '-h' : null }, title) : null, body);
}

export function demoBanner(text) {
  return h('div', { class: 'demo-banner', role: 'note' }, icon('info', { size: 18 }),
    h('p', null, h('b', null, 'Demo mode. '), text || 'These are illustrative values and sample content so you can see how the app works. They are not real market data or real news.'));
}

export function ageText(iso) { return age(iso); }
