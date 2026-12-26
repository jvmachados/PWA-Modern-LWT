// Faz o app abrir sem internet: tenta a versão mais nova e, se não der, usa a cópia guardada.
const CACHE = 'leitor-v11';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'ajustes.js', 'aparencia.js', 'biblioteca.js', 'deposito.js',
  'estado.js', 'gravacao.js', 'idiomas.js', 'leitor.js', 'memoria.js', 'palavras.js', 'pasta.js', 'repeticao.js', 'revisao.js', 'tela.js', 'tocador.js', 'voz.js',
  'manifest.webmanifest', 'icones/leitor.svg', 'icones/leitor-192.png', 'icones/leitor-512.png',
  'icones/leitor-mascara-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (nome.startsWith('leitor-') && nome !== CACHE) await caches.delete(nome);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(e.request, { ignoreSearch: true });
    // Com internet ruim, não espera mais que 3 segundos se já houver cópia.
    const sinal = guardada ? AbortSignal.timeout(3000) : undefined;
    try {
      const resposta = await fetch(e.request, { cache: 'no-cache', signal: sinal });
      if (resposta.ok) await cache.put(e.request, resposta.clone());
      return resposta;
    } catch {
      return guardada ?? Response.error();
    }
  })());
});
