// Frota ACB - service worker (deixa o app instalável e abrindo sem internet)
// A CADA PUBLICAÇÃO, suba o número abaixo (frota-v2, frota-v3...). Sem isso o celular pode ficar na versão antiga.
const CACHE = 'frota-v1';
const CORE = ['./', './index.html', './manifest.json', './logo-acb.png',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('frota-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Só cuida dos arquivos da própria Frota. Firebase e outros sites vão sempre pela rede.
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;

  // Página: rede primeiro (sempre a versão mais nova); sem internet, abre a cópia guardada
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      fetch(req).then(resp => {
        if (resp && resp.ok) { const copy = resp.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {}); }
        return resp;
      }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // Imagens e manifest: cache primeiro, atualizando em segundo plano
  e.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req).then(resp => {
        if (resp && resp.status === 200) { const copy = resp.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
        return resp;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
