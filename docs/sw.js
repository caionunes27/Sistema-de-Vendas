/* Service worker: guarda os arquivos do sistema para funcionar sem internet.
   Ao mudar qualquer arquivo do sistema, aumente o número da VERSAO abaixo. */
const VERSAO = 'sv-1.2.0';
const ARQUIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/estilo.css',
  'js/util.js', 'js/db.js', 'js/taxas.js', 'js/sync.js', 'js/nfe.js', 'js/pdf.js', 'js/scanner.js',
  'js/tela-inicio.js', 'js/tela-vender.js', 'js/tela-estoque.js', 'js/tela-compras.js',
  'js/tela-vendas.js', 'js/tela-relatorios.js', 'js/tela-outras.js', 'js/app.js',
  'vendor/html5-qrcode.min.js', 'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js',
  'vendor/JsBarcode.all.min.js', 'vendor/firebase-bundle.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(chaves => Promise.all(chaves.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Primeiro tenta a internet (para pegar atualizações); sem internet, usa a cópia guardada.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(resp => {
      if (resp && resp.ok) { const copia = resp.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); }
      return resp;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
