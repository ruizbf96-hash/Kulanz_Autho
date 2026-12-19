/* Service worker — coque hors-ligne.
   Change CACHE à chaque mise en ligne pour forcer la mise à jour. */
const CACHE = 'commentaire-tech-test-v40';
const PREFIXE = 'commentaire-tech-test-';   // test et production ont chacun leurs caches
// outil de lecture du châssis : cache à part, gardé d'une version à l'autre
const OCR_CACHE = 'ocr-tesseract-5.1.1';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './lib/qrcode.js', '../js/feuille-a4.js', '../js/ccr-cle.js', '../js/ccr-crypto.js', '../js/pj-tech.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== OCR_CACHE && (k.indexOf(PREFIXE) === 0 || /^commentaire-tech-(test2-)?v\d+$/.test(k))).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // fichiers de l'outil de lecture : gros et fixes → cache d'abord, réseau sinon
  if (new URL(r.url).pathname.indexOf('/ocr/') >= 0) {
    e.respondWith(caches.open(OCR_CACHE).then(c => c.match(r).then(m => m || fetch(r).then(resp => {
      if (resp.ok) c.put(r, resp.clone());
      return resp;
    }))));
    return;
  }
  // réseau d'abord pour la coque, cache en secours : l'atelier passe hors-ligne sans prévenir
  e.respondWith(
    fetch(r).then(resp => {
      const copy = resp.clone();
      caches.open(CACHE).then(c => c.put(r, copy));
      return resp;
    }).catch(() => caches.match(r).then(m => m || caches.match('./index.html')))
  );
});
