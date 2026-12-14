import { h, icon, clear } from './lib/dom.js';
import { initTerms } from './lib/terms.js';
import { clearMemo, loadData, fileHealth } from './lib/data.js';
import { age } from './lib/format.js';

const ROUTES = {
  '': () => import('./views/today.js'),
  markets: () => import('./views/markets.js'),
  sector: () => import('./views/sector.js'),
  earnings: () => import('./views/earnings.js'),
  learn: () => import('./views/learn.js'),
  about: () => import('./views/about.js'),
  // Phase 2+ routes plug in here: stress, connections, ai, analysis, ideas, changes, calendar, sandbox.
};
const TABS = [['', 'Today', 'today'], ['markets', 'Markets', 'markets'], ['earnings', 'Earnings', 'earnings'], ['learn', 'Learn', 'learn']];
const TITLES = { '': 'Today', markets: 'Markets', sector: 'Sector', earnings: 'Earnings', learn: 'Learn', about: 'About the data' };

const main = document.getElementById('main');
const status = document.getElementById('status');

function parse() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const name = parts[0] && ROUTES[parts[0]] ? parts[0] : '';
  return { name, args: parts.slice(1) };
}

function paintNav(name) {
  const active = name === 'sector' ? 'markets' : name;
  document.querySelectorAll('[data-tab]').forEach((a) => {
    if (a.dataset.tab === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

let token = 0;
async function route() {
  const my = ++token;
  const { name, args } = parse();
  paintNav(name);
  document.title = `${TITLES[name] || 'Market Fluent'} · Market Fluent`;
  try {
    const mod = await ROUTES[name]();
    if (my !== token) return;
    const view = h('div', { class: 'view' });
    clear(main).append(view);
    await mod.render(view, args);
    if (my !== token) return;
    main.focus({ preventScroll: true });
    if (!(name === 'learn' && args[0] === 'glossary' && args[1])) window.scrollTo({ top: 0 });
  } catch (e) {
    console.error(e);
    clear(main).append(h('div', { class: 'view' }, h('div', { class: 'state state-error', role: 'alert' }, icon('alert', { size: 22 }),
      h('div', null, h('p', { class: 'state-title' }, 'Something went wrong loading this page'), h('p', { class: 'state-text' }, String(e.message || e))))));
  }
}

async function paintStatus() {
  const { data, error } = await loadData('market');
  const b = await loadData('briefing');
  const meta = b.data?.meta;
  const hl = error || b.error ? { tone: 'stale', text: 'Offline or unavailable' } : fileHealth(meta);
  status.replaceChildren(h('a', { href: '#/about', class: `pill t-${hl.tone}`, 'aria-label': `Data status: ${hl.text}. Updated ${meta ? age(meta.generatedAt) : 'unknown'}. Open data details.` },
    h('span', { class: 'pdot', 'aria-hidden': 'true' }), h('span', null, hl.tone === 'demo' ? 'Demo data' : meta ? `Updated ${age(meta.generatedAt)}` : 'No data')));
}

async function refresh(btn) {
  btn.disabled = true; btn.classList.add('spin');
  clearMemo();
  try { await Promise.all(['briefing', 'market', 'earnings', 'earnings-notes', 'quiz', 'glossary-added'].map((n) => loadData(n, { force: true }))); } catch { /* states render per view */ }
  await paintStatus(); await route();
  btn.disabled = false; btn.classList.remove('spin');
}

function shell() {
  const nav = document.getElementById('tabs');
  nav.append(...TABS.map(([r, label, ic]) => h('a', { href: `#/${r}`, 'data-tab': r }, icon(ic, { size: 22 }), h('span', null, label))));
  const btn = document.getElementById('refresh');
  btn.prepend(icon('refresh', { size: 18 }));
  btn.addEventListener('click', () => refresh(btn));
}

(async function start() {
  shell();
  await initTerms();
  window.addEventListener('hashchange', route);
  await Promise.all([route(), paintStatus()]);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* not available in this context */ });
  }
})();
