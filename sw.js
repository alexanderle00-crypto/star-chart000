// Fresh copy first, saved copy when offline.
const CACHE = 'star-chart-6';
const FILES = ['./', 'index.html', 'chart.html', 'ideas.html', 'progress.html', 'help.html', 'privacy.html', 'style.css', 'site.css', 'logic.js', 'sky.js', 'app.js', 'site.js', 'config.js', 'manifest.webmanifest', 'fonts/gabarito.woff2', 'fonts/gabarito-ext.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/shot-wide.webp', 'icons/shot-phone.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('star-chart-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Some hosts serve chart.html as /chart, so look for the page under both names.
// A saved copy that came from a redirect has to be rebuilt before a browser will open it as a page.
const saved = async req => {
  const r = await caches.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && (await caches.match(new URL(req.url).pathname.replace(/\/$/, '') + '.html') || await caches.match('./')));
  if (!r) return Response.error();
  return r.redirected ? new Response(await r.blob(), { status: r.status, headers: r.headers }) : r;
};
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => saved(e.request)));
});
