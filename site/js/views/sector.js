import { h, icon } from '../lib/dom.js';
import { loadData, loadContent } from '../lib/data.js';
import { pct, pts } from '../lib/format.js';
import { badge, caption, state, saveBtn, sourceLine, loading } from '../lib/ui.js';

export async function render(root, [id]) {
  root.append(loading());
  const [sc, m, b] = await Promise.all([loadContent('sectors'), loadData('market'), loadData('briefing')]);
  root.replaceChildren();
  const S = sc.data?.sectors.find((s) => s.id === id);
  if (!S) { root.append(state('empty', 'Sector not found', null, h('a', { href: '#/markets' }, 'Back to Markets'))); return; }
  const md = m.data?.sectors.find((s) => s.id === id), bench = m.data?.benchmark;
  root.append(h('a', { class: 'back', href: '#/markets' }, icon('back', { size: 16 }), 'Markets'),
    h('header', { class: 'page-head' }, h('h1', null, S.name), h('p', { class: 'lede' }, `Tracked here with the ${S.etf} ETF. ${S.cyclical}`), saveBtn('sector', S.id, S.name)));

  if (md) {
    const periods = ['1D', '1W', '1M', '3M'];
    root.append(h('section', { class: 'card', 'aria-labelledby': 'perf-h' }, h('h2', { id: 'perf-h' }, 'Recent performance'),
      h('figure', { class: 'chart' },
        h('table', { class: 'perf' },
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, ''), periods.map((p) => h('th', { scope: 'col' }, p)))),
          h('tbody', null,
            h('tr', null, h('th', { scope: 'row' }, S.etf), periods.map((p) => h('td', null, pct(md.returns?.[p])))),
            h('tr', null, h('th', { scope: 'row' }, 'S&P 500 (SPY)'), periods.map((p) => h('td', null, pct(bench?.returns?.[p])))),
            h('tr', { class: 'rel' }, h('th', { scope: 'row' }, 'Difference'), periods.map((p) => h('td', null, md.returns?.[p] == null ? 'n/a' : pts(md.returns[p] - bench.returns[p], 2)))))),
        caption({ period: '1 day, 1 week, 1 month, 3 months to latest close', units: 'percent total price change; difference in percentage points', source: md.source?.name, asOf: md.asOf })),
      h('p', { class: 'muted small' }, badge(md), ' Price change only; dividends are not included.')));
  }
  const list = (title, items) => h('section', { class: 'card' }, h('h2', null, title), h('ul', { class: 'bul' }, items.map((x) => h('li', null, x))));
  root.append(h('section', { class: 'card' }, h('h2', null, 'What it includes'), h('p', null, S.includes)),
    list('What tends to drive it', S.drivers), list('Key risks', S.risks), list('Catalysts to watch', S.catalysts));

  const news = b.data?.sectorNews?.[id] || [];
  const srcMap = new Map((b.data?.sources || []).map((s) => [s.id, s]));
  root.append(h('section', { class: 'card' }, h('h2', null, 'Notable news'),
    news.length ? h('ul', { class: 'newslist' }, news.map((n) => h('li', null, h('p', null, n.text), h('ul', { class: 'srclist' }, (n.sources || []).map((sid) => srcMap.get(sid)).filter(Boolean).map(sourceLine)))))
      : state('empty', 'No sector news in today’s briefing', b.data?.meta?.mode === 'demo' ? 'Demo mode does not include sector news. The live daily briefing adds sourced items here.' : 'Nothing notable was reported for this sector in the last 24 hours.')));
  root.append(h('section', { class: 'card' }, h('h2', null, 'Example companies'),
    h('p', { class: 'muted small' }, 'Large, well-known members, listed for learning. Inclusion is not a recommendation.'),
    h('ul', { class: 'chips' }, S.examples.map((x) => h('li', null, x)))));
}
