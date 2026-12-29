// Çok çekirdekli okuma için sayfanın yalıtılmış olması gerekir; GitHub bu başlıkları vermediği için burada eklenir.
const yalit = r => { const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
// Büyük dosyalar bir kez iner; sayfa dosyaları internet varsa hep tazelenir, yoksa son hali açılır.
const AD = 'yesil-kargo-1';
const SAYFA = ['./', 'uygulama.js', 'cekirdek.js', 'okuyucu.js', 'bolgeler.json', 'manifest.webmanifest', 'simge.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(AD).then(d => d.addAll(SAYFA))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(a => a.startsWith('yesil-kargo-') && a !== AD).map(a => caches.delete(a)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const d = await caches.open(AD), v = await d.match(e.request), buyuk = /\/(model|ort)\//.test(e.request.url);
    if (v && buyuk) return yalit(v);
    try { const r = await fetch(e.request.url, { cache: buyuk ? 'default' : 'no-cache' }); if (r.ok && r.status === 200) d.put(e.request, r.clone()); return yalit(r); } catch (h) { if (v) return yalit(v); throw h; }
  })());
});
