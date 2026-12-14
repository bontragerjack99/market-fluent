import { h } from '../lib/dom.js';
import { loadData, fileHealth, TYPES } from '../lib/data.js';
import { dateTime } from '../lib/format.js';
import { pageHead, badge } from '../lib/ui.js';

export async function render(root) {
  root.append(pageHead('About the data', 'Where every number comes from, how fresh it is, and what this app will not do.'));
  const files = [['briefing', 'Daily briefing and knowledge check'], ['market', 'Market dashboard and sectors'], ['earnings', 'Earnings']];
  const res = await Promise.all(files.map(([f]) => loadData(f)));
  root.append(h('section', { class: 'card' }, h('h2', null, 'Data status'),
    h('ul', { class: 'wlist' }, files.map(([f, label], i) => {
      const meta = res[i].data?.meta; const hl = res[i].error ? { tone: 'stale', text: `Failed to load: ${res[i].error}` } : fileHealth(meta);
      return h('li', null, h('span', null, h('b', null, label)), h('span', { class: `badge t-${hl.tone}` }, hl.text), h('span', { class: 'muted small' }, meta ? `Last updated ${dateTime(meta.generatedAt)}` : ''));
    }))));
  root.append(h('section', { class: 'card' }, h('h2', null, 'Labels you will see'),
    h('dl', { class: 'labels' }, Object.values(TYPES).map((t) => [h('dt', null, badge(t)), h('dd', null, t.help)]))));
  root.append(h('section', { class: 'card' }, h('h2', null, 'Sources'), h('ul', { class: 'bul' },
    h('li', null, 'Index levels, Treasury yields, the dollar index, oil, and the VIX: ', h('a', { href: 'https://fred.stlouisfed.org/', target: '_blank', rel: 'noopener noreferrer' }, 'FRED'), ', Federal Reserve Bank of St. Louis. Official end-of-day values, usually published the next morning.'),
    h('li', null, 'Sector, small-cap, gold, and equal-weight ETF prices: Alpha Vantage free tier, end of day.'),
    h('li', null, 'Earnings calendar and consensus estimates: Finnhub free tier. Other providers may show different consensus numbers.'),
    h('li', null, 'Company filings and earnings releases: ', h('a', { href: 'https://www.sec.gov/edgar/search/', target: '_blank', rel: 'noopener noreferrer' }, 'SEC EDGAR'), '.'),
    h('li', null, 'The written briefing is researched and drafted once a day by an AI model (Claude) from public sources, with links to each. It can make mistakes, so check the primary sources for anything important.'))));
  root.append(h('section', { class: 'card' }, h('h2', null, 'What this app is not'),
    h('p', null, 'Market Fluent is for education. It does not give personalized advice, buy or sell recommendations, or price targets, and it does not know your financial situation. Past patterns do not predict future returns.')));
  root.append(h('section', { class: 'card' }, h('h2', null, 'Coming in later phases'), h('ul', { class: 'bul' },
    ['Market stress meter with its inputs shown', 'Rates, oil, and market connections explained with diagrams', 'Technology and AI supply-chain map', 'Fundamental and technical analysis views', 'Research ideas with risks and counter-cases', 'What changed since yesterday, with past briefings', 'Economic and earnings calendar', 'Educational portfolio sandbox'].map((x) => h('li', null, x)))));
}
