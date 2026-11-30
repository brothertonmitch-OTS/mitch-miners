// Salvage Rig service worker: network-first, so new versions always load when online,
// with a cached copy so the game still opens offline.
const CACHE = 'salvage-rig-v4';
const CORE = ['./', './index.html', './rig/rig.js', './rig/theme.js', './rig/music.js', './rig/rig.css', './js/audio.js',
  './js/art/kit.js', './js/art/tools.js', './js/art/enemies.js', './js/art/icons.js', './js/art/world.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // fonts etc. go straight to the network
  e.respondWith(
    // 'no-cache' revalidates with the server every time (cheap 304s), so a fresh publish shows up at once
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
