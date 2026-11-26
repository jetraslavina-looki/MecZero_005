// Service worker de MecZero: precarga la app para uso sin red y atiende los avisos del sistema.
const V = 'meczero-6cf08e74';
const CORE = ["./", "css/app.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "index.html", "js/ai.js", "js/app.js", "js/core.js", "js/seed.js", "js/server.js", "js/sync.js", "js/ui.js", "js/views1.js", "js/views2.js", "js/views3.js", "manifest.webmanifest", "vendor/fonts/barlow-condensed-latin-600-normal.woff2", "vendor/fonts/barlow-condensed-latin-700-normal.woff2", "vendor/fonts/barlow-latin-400-normal.woff2", "vendor/fonts/barlow-latin-600-normal.woff2", "vendor/jsqr.js", "vendor/pglite/chunk-BD5WXLQO.js", "vendor/pglite/chunk-KLBW4PNS.js", "vendor/pglite/chunk-N66TTF7B.js", "vendor/pglite/chunk-UCFNZJLR.js", "vendor/pglite/chunk-UYHX356B.js", "vendor/pglite/chunk-VQDTEBLE.js", "vendor/pglite/chunk-XZUEO4BZ.js", "vendor/pglite/chunk-Y6PULSM7.js", "vendor/pglite/chunk-ZSOCVAT7.js", "vendor/pglite/index.js", "vendor/pglite/initdb.js", "vendor/pglite/initdb.wasm", "vendor/pglite/pglite.data", "vendor/pglite/pglite.js", "vendor/pglite/pglite.wasm", "vendor/qrcode.js"];
const EXTRA = ["manuals/Manual_AirForce_GA55.pdf", "manuals/Manual_Injectra_E220.pdf", "manuals/Manual_Polymax_X90.pdf", "manuals/Manual_ThermoCore_800.pdf", "samples/vale_ot.png", "vendor/tesseract/lang/spa.traineddata.gz", "vendor/tesseract/tesseract-core-lstm.wasm.js", "vendor/tesseract/tesseract-core-relaxedsimd-lstm.wasm.js", "vendor/tesseract/tesseract-core-simd-lstm.wasm.js", "vendor/tesseract/tesseract.min.js", "vendor/tesseract/worker.min.js"];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all(CORE.map(u => c.add(u).catch(() => {})));
    self.skipWaiting();
    Promise.all(EXTRA.map(u => c.add(u).catch(() => {})));   // OCR y manuales: se descargan en segundo plano
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V && k.startsWith('meczero-')) await caches.delete(k); await self.clients.claim(); })());
});
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || r.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(r, { ignoreSearch: true });
    if (hit) return hit;
    try { const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; }
    catch (err) { if (r.mode === 'navigate') return (await c.match('./')) || (await c.match('index.html')); throw err; }
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const link = (e.notification.data && e.notification.data.link) || 'alertas';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { c.postMessage({ type: 'nav', link }); return c.focus(); }
    return self.clients.openWindow('./#/' + link);
  }));
});
self.addEventListener('push', e => {   // listo para push reales cuando exista un servidor emisor
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || 'MecZero', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { link: d.link || 'alertas' } }));
});
