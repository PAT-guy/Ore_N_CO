// Service worker d'Ore N Co : le jeu reste jouable hors ligne après une première visite.
// Stratégie : réseau d'abord pour la page (pour recevoir les mises à jour), cache d'abord pour les fichiers versionnés.
const CACHE = 'orenco-v0.63';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(['./', './index.html', './manifest.webmanifest', './icons/icon.svg']);
    const page = await cache.match('./index.html');
    const html = await page.text();
    const scope = self.registration.scope;
    const assetsRoot = new URL('assets/', scope).href;
    const bundles = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
      .map(([, path]) => new URL(path, scope).href)
      .filter((url) => url.startsWith(assetsRoot) && /\.(?:js|css)$/.test(url));
    await cache.addAll([...new Set(bundles)]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('orenco-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.cache === 'no-store') return; // contrôle de version : toujours le réseau
  const isPage = req.mode === 'navigate';
  e.respondWith(
    isPage
      ? fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return r; }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
      : caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })),
  );
});
