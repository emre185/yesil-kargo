// Büyük dosyalar bir kez iner; sayfa dosyaları internet varsa hep tazelenir, yoksa son hali açılır.
const AD = 'yesil-kargo-1';
const SAYFA = ['./', 'uygulama.js', 'cekirdek.js', 'bolgeler.json', 'manifest.webmanifest', 'simge.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(AD).then(d => d.addAll(SAYFA))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(a => a.startsWith('yesil-kargo-') && a !== AD).map(a => caches.delete(a)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const d = await caches.open(AD), v = await d.match(e.request), buyuk = /\/(model|ort)\//.test(e.request.url);
    if (v && buyuk) return v;
    try { const r = await fetch(e.request); if (r.ok && r.status === 200) d.put(e.request, r.clone()); return r; } catch (h) { if (v) return v; throw h; }
  })());
});
