// Service worker do Volta: guarda todos os arquivos do app para uso offline.
// Ao publicar uma nova versão, altere VERSION (o script scripts/stamp-sw.mjs faz isso automaticamente).
const VERSION = 'volta-11d0788a06';
const ASSETS = [
  './',
  './fonts/archivo-var.woff2',
  './icons/apple-touch-icon.png',
  './icons/badge-96.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon.svg',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  './index.html',
  './manifest.webmanifest',
  './src/app.js',
  './src/core/engine.js',
  './src/core/figure.js',
  './src/core/moves.js',
  './src/core/parser.js',
  './src/core/plan.js',
  './src/core/sample.js',
  './src/core/stats.js',
  './src/core/storage.js',
  './src/core/text.js',
  './src/theme-boot.js',
  './src/ui/demo.js',
  './src/ui/dom.js',
  './src/ui/done.js',
  './src/ui/feedback.js',
  './src/ui/history.js',
  './src/ui/home.js',
  './src/ui/review.js',
  './src/ui/run.js',
  './src/ui/settings.js',
  './styles.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// Cache primeiro (o app inteiro é estático); navegação sempre cai no index.html.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true }).then((cached) => cached || fetch(req)),
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      });
    }),
  );
});

// Tocar na notificação traz o app de volta.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const client = list.find((c) => 'focus' in c);
      if (client) return client.focus();
      return self.clients.openWindow('./#/run');
    }),
  );
});
