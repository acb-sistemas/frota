// Frota ACB - service worker (deixa o app instalável e abrindo sem internet)
// A CADA PUBLICAÇÃO, suba o número abaixo (frota-v2, frota-v3...). Sem isso o celular pode ficar na versão antiga.
const CACHE = 'frota-v12';
const CORE = ['./', './index.html', './manifest.json', './logo-acb.png',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
// Programas do banco de dados (Firebase). Ficam guardados para o app abrir sem internet.
const SDK = ['app', 'auth', 'firestore'].map(n => 'https://www.gstatic.com/firebasejs/10.14.1/firebase-' + n + '-compat.js');

// Reconhecimento de veículo na foto da frente (~7 MB). Fica num cache próprio, que NÃO é apagado a cada versão,
// para o celular baixar só uma vez e conseguir conferir a foto mesmo sem internet.
const IA_CACHE = 'ia-veiculo-v1';
const IA_URLS = ['https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/', 'https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_0.50_224/'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).then(() => c.addAll(SDK).catch(() => {}))).catch(() => {}));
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
  // Programas do Firebase: usa a cópia guardada (o número da versão está no endereço, então não mudam)
  if (SDK.includes(req.url)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(resp => { if (resp && resp.ok) { const copy = resp.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return resp; })));
    return;
  }
  if (IA_URLS.some(p => req.url.startsWith(p))) {
    e.respondWith(caches.open(IA_CACHE).then(c => c.match(req).then(r => r || fetch(req).then(resp => { if (resp && (resp.ok || resp.type === 'opaque')) c.put(req, resp.clone()); return resp; }))));
    return;
  }
  // Só cuida dos arquivos da própria Frota. Firebase e outros sites vão sempre pela rede.
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;

  // Página: rede primeiro (sempre a versão mais nova); sem internet, abre a cópia guardada
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache' }).then(resp => {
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
