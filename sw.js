// Fresh copy first, saved copy when offline.
const CACHE = 'star-chart-3';
const FILES = ['./', 'index.html', 'chart.html', 'ideas.html', 'progress.html', 'help.html', 'privacy.html', 'style.css', 'site.css', 'logic.js', 'sky.js', 'app.js', 'site.js', 'config.js', 'manifest.webmanifest', 'fonts/gabarito.woff2', 'fonts/gabarito-ext.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/shot-wide.webp', 'icons/shot-phone.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('star-chart-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
