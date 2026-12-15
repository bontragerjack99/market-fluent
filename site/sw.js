// Offline support. App shell: cache-first. Data: network-first, falling back to the
// last cached copy. The UI labels cached data by its own as-of time, never as fresh.
const VERSION = 'mf-v3';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/lib/dom.js', 'js/lib/format.js', 'js/lib/store.js', 'js/lib/data.js',
  'js/lib/market-hours.js', 'js/lib/ui.js', 'js/lib/terms.js', 'js/lib/charts.js', 'js/views/today.js', 'js/views/quiz.js', 'js/views/markets.js',
  'js/views/sector.js', 'js/views/earnings.js', 'js/views/learn.js', 'js/views/about.js', 'js/views/review.js', 'js/views/predictions.js', 'content/sectors.json', 'content/glossary.json',
  'content/lessons.json', 'fonts/geist.woff2', 'fonts/newsreader.woff2', 'icons/icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => {
    const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r;
  })));
});
