// GitHub Pages no permite poner cabeceras; este service worker añade las que el navegador exige para usar varios núcleos
// (SharedArrayBuffer), y así el cálculo 3D va unas 3 veces más rápido. Solo afecta a esta carpeta. Los modelos se guardan
// en la caché del navegador para no descargarlos otra vez.
const CACHE = 'espai-modelos-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('espai-modelos') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
const con = r => { if (!r || r.status === 0) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin || (q.cache === 'only-if-cached' && q.mode !== 'same-origin')) return;
  if (/\/vendor\/(models\/espai|ort-espai)\/.*\.(onnx|wasm)$/.test(new URL(q.url).pathname)) {
    e.respondWith((async () => { const c = await caches.open(CACHE).catch(() => null), g = await c?.match(q.url); if (g) return con(g); const r = await fetch(q); if (r.ok && c) e.waitUntil(c.put(q.url, r.clone()).catch(() => { })); return con(r); })()); return;
  }
  e.respondWith(fetch(q).then(con));
});
