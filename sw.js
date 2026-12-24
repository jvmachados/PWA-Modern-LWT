// Faz o app abrir sem internet: tenta a versão mais nova e, se não der, usa a cópia guardada.
const CACHE = 'leitor-v1';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'pasta.js', 'memoria.js',
  'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const resposta = await fetch(e.request, { cache: 'no-cache' });
      if (resposta.ok) await cache.put(e.request, resposta.clone());
      return resposta;
    } catch {
      return await cache.match(e.request, { ignoreSearch: true }) ?? Response.error();
    }
  })());
});
