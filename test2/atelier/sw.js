/* Service worker — coque hors-ligne.
   Change CACHE à chaque mise en ligne pour forcer la mise à jour. */
const CACHE = 'commentaire-tech-v11';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // réseau d'abord pour la coque, cache en secours : l'atelier passe hors-ligne sans prévenir
  e.respondWith(
    fetch(r).then(resp => {
      const copy = resp.clone();
      caches.open(CACHE).then(c => c.put(r, copy));
      return resp;
    }).catch(() => caches.match(r).then(m => m || caches.match('./index.html')))
  );
});
