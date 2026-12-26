// Offline support: keeps the app working with no internet.
// Bump VERSION whenever you change any file so the tablet picks up the update.
const VERSION = 'doodle-v19';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'lessons.js', 'atelier.html', 'atelier.css', 'atelier.js', 'atelier-pages.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Duo is never served from, kept in, or answered by the offline copies: its pages and its requests go straight to the network
  const url = new URL(e.request.url);
  if (url.pathname.includes('/duo-') || (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname))) return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    // also keep a copy of the font so it works offline
    if (res.ok && /fonts\.(googleapis|gstatic)\.com/.test(e.request.url)) {
      const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match('index.html'))));
});
