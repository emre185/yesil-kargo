import { Eslestirici, Takipci, sade } from './cekirdek.js';
const $ = i => document.getElementById(i), v = $('v'), c = $('c'), x = c.getContext('2d');
const k = document.createElement('canvas'), kx = k.getContext('2d', { willReadFrequently: true });
const YUK = 27.98e6; // model + çalıştırıcı boyutu, ilerleme yüzdesi için
let es, veri, takip = null, secili = [], ozel = [], hazir = false, acik = false, bekliyor = null, ms = 0, fps = 0, son = 0, gorulen = [];
const al = a => { try { return JSON.parse(localStorage.getItem(a)); } catch { return null; } }, koy = (a, d) => { try { localStorage.setItem(a, JSON.stringify(d)); } catch {} };
veri = await (await fetch('bolgeler.json')).json(); ozel = al('ozel') || []; es = new Eslestirici(veri, ozel);
secili = (al('bolgeler') || []).filter(b => es.tur.has(b));
function dugmeler() { // önce seçililer, sonra kamerada okunanlar, sonra liste
  const ham = $('ara').value.trim(), a = sade(ham), ilk = [...new Set([...secili, ...gorulen])], hepsi = [...es.bolgeler].sort((p, q) => p.localeCompare(q, 'tr'));
  const l = a ? hepsi.filter(b => sade(b).includes(a)).sort((p, q) => sade(q).startsWith(a) - sade(p).startsWith(a)) : [...ilk, ...hepsi.filter(b => !ilk.includes(b))];
  const d = l.map(b => { const d = document.createElement('button'), s = secili.includes(b); d.textContent = b; d.className = s ? 'sec' : gorulen.includes(b) ? 'gor' : ''; d.setAttribute('aria-pressed', s); d.onclick = () => sec(b); return d; });
  if (a.length > 2 && !es.adlar.has(a.replace(/ /g, ''))) { const e = document.createElement('button'); e.textContent = `"${ham}" yazısını ekle`; e.onclick = () => { ozel.push(ham); koy('ozel', ozel); es = new Eslestirici(veri, ozel); isci.postMessage({ bolgeler: veri, ozel }); sec(ham); }; d.push(e); }
  $('sat').replaceChildren(...d);
}
function sec(b) { secili = secili.includes(b) ? secili.filter(q => q !== b) : [...secili, b]; koy('bolgeler', secili); $('ara').value = ''; dugmeler(); $('sat').scrollLeft = 0; }
$('ara').oninput = dugmeler; dugmeler();

// Önbellek ve çok çekirdek için sw.js devreye girmeli. İlk açılışta (veya güncellemede) sayfa bir kez kendini yeniler.
if ('serviceWorker' in navigator) {
  const s = navigator.serviceWorker, bekle = ms => new Promise(r => setTimeout(r, ms));
  await Promise.race([bekle(6000), (async () => {
    const r = await s.register('sw.js'), y = r.installing || r.waiting;
    if (y && y.state !== 'activated') await new Promise(t => y.addEventListener('statechange', () => /activated|redundant/.test(y.state) && t()));
    if (!s.controller) await new Promise(t => s.addEventListener('controllerchange', t, { once: true }));
  })().catch(() => {})]);
  let yenilendi = true; try { yenilendi = sessionStorage.getItem('yenilendi'); sessionStorage.setItem('yenilendi', '1'); } catch {}
  if (!self.crossOriginIsolated && s.controller && !yenilendi) { location.reload(); await new Promise(() => {}); }
}
let fotoBekle = null, sorun = '', okumaBekci, isci, cekirdek = self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2)) : 1, bekci;
function isciBaslat() {
  isci?.terminate(); isci = new Worker('okuyucu.js', { type: 'module' });
  const tekle = m => { clearTimeout(bekci); if (cekirdek > 1 && !hazir) { cekirdek = 1; isciBaslat(); } else $('hata').textContent = m; }; // çok çekirdek açılamazsa tek çekirdekle dene
  isci.onerror = () => tekle('Okuma bölümü başlatılamadı. Tarayıcını güncelleyip yeniden dene.');
  isci.onmessage = ({ data: d }) => {
    if (d.yuk) { $('kamera').textContent = `Hazırlanıyor %${Math.min(99, Math.round(d.yuk / YUK * 100))}`; clearTimeout(bekci); bekci = setTimeout(() => tekle('Hazırlık takıldı. Sayfayı yenile.'), 25000); }
    else if (d.hazir) { clearTimeout(bekci); hazir = true; $('kamera').disabled = false; $('kamera').textContent = 'Kamerayı aç'; }
    else if (d.hata) tekle('Yüklenemedi: ' + d.hata);
    else {
      clearTimeout(okumaBekci); if (d.foto) { const f = fotoBekle; fotoBekle = null; f?.(d); return; } if (!bekliyor) return; sorun = d.sorun;
      ms = ms ? .6 * ms + .4 * d.ms : d.ms; const { hedef, o } = bekliyor; bekliyor = null; if (hedef !== takip) return;
      const kucult = l => l.map(p => p * o); hedef.sonuc(d.kume.map(e => ({ ...e, q: e.q.map(kucult), c: kucult(e.c) })), es, d.atlanan);
      const y = [...new Set(hedef.kargolar.flatMap(k => k.bolge))].sort(); if (y.join() !== gorulen.join()) { gorulen = y; if (!$('ara').value) dugmeler(); }
    }
  };
  isci.postMessage({ bolgeler: veri, ozel }); isci.postMessage({ basla: cekirdek });
}
isciBaslat();

$('kamera').onclick = async () => {
  try {
    v.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 } } });
    await ac(); araclar(v.srcObject.getVideoTracks()[0]);
  } catch (h) { $('hata').textContent = h.name === 'NotAllowedError' ? 'Kamera izni verilmedi. Tarayıcı ayarlarından bu sayfaya kamera izni ver.' : 'Kamera açılamadı: ' + h.message; }
};
$('dosya').onchange = async e => { const f = e.target.files[0]; if (!f) return; v.srcObject = null; v.src = URL.createObjectURL(f); try { await ac(); } catch { $('hata').textContent = 'Bu video açılamadı.'; } };
// Telefon destekliyorsa yakınlaştırma ve ışık düğmeleri
function araclar(iz) {
  const y = iz.getCapabilities?.() || {}, d = [], ekle = (ad, f) => { const b = document.createElement('button'); b.textContent = ad; b.onclick = () => f(b); d.push(b); return b; };
  if (y.zoom?.max >= 2) for (const z of [1, 2, 3].filter(z => z >= y.zoom.min && z <= y.zoom.max)) ekle(z + '×', b => iz.applyConstraints({ advanced: [{ zoom: z }] }).then(() => { d.forEach(q => q.textContent.endsWith('×') && q.classList.toggle('sec', q === b)); takip = null; }, () => {}));
  if (y.torch) ekle('Işık', b => { const a = !b.classList.contains('sec'); iz.applyConstraints({ advanced: [{ torch: a }] }).then(() => b.classList.toggle('sec', a), () => {}); });
  const f = document.createElement('label'); f.className = 'dosya'; f.textContent = 'Fotoğrafla oku'; const g = document.createElement('input'); Object.assign(g, { type: 'file', accept: 'image/*', capture: 'environment', onchange: fotoOku }); f.append(g); d.push(f);
  if (y.focusMode?.includes('continuous')) iz.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  $('arac').replaceChildren(...d);
}
async function ac() { await v.play(); $('bas').hidden = true; $('bas').style.display = 'none'; takip = null; if (!acik) { acik = true; siradaki(); } navigator.wakeLock?.request('screen').catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (acik && !document.hidden) { v.play().catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {}); } });

let sonV = -1;
const siradaki = () => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(kare) : requestAnimationFrame(kare); // yalnızca yeni kare gelince çalış
function kare(simdi, bilgisi) {
  siradaki();
  const W = v.videoWidth, H = v.videoHeight; if (!W || (!bilgisi && v.currentTime === sonV)) return; sonV = v.currentTime;
  const t = simdi / 1000; fps = fps * .9 + .1 / Math.max(.001, t - son); son = t;
  const oc = Math.min(1, 1280 / Math.max(W, H)), cw = Math.round(W * oc), ch = Math.round(H * oc); // çizim katmanı videonun üstünde, daha küçük
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; const o = 480 / Math.max(W, H); k.width = Math.round(W * o); k.height = Math.round(H * o); takip = null; }
  takip ||= new Takipci(k.width, k.height);
  kx.drawImage(v, 0, 0, k.width, k.height);
  const o = W / k.width, l = takip.kare(kx.getImageData(0, 0, k.width, k.height).data, t);
  if (hazir && !bekliyor && !fotoBekle) {
    bekliyor = { hedef: takip, o: 1 / o }; takip.yakala(); const turler = [...new Set(secili.map(b => es.tur.get(b)))];
    const bilinen = l.map(g => { const q = g.q.map(p => [p[0] * o, p[1] * o]); return { no: g.no, q, c: [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], alan: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), eski: t - (g.son ?? 0), okuma: g.okuma, emin: g.bolge.length > 0 && (g.okuma > 2 || turler.every(t => g.bolge.some(b => es.tur.get(b) === t))) }; });
    kareAl(W, H).then(bmp => { bekciKur(); isci.postMessage({ bmp, bilinen, turler }, [bmp]); }).catch(h => { bekliyor = null; sorun = 'Görüntü alınamadı: ' + h.message; }); // tam çözünürlük yalnızca okumaya gider
  }
  x.clearRect(0, 0, cw, ch);
  ciz(l, cw / k.width);
  const n = l.filter(benim).length, bilgi = `${fps.toFixed(0)} kare/sn, okuma ${ms ? (ms / 1000).toFixed(1).replace('.', ',') : '-'} sn, ${W}×${H}, ${cekirdek} çekirdek${sorun ? '. HATA: ' + sorun : ''}`;
  $('durum').textContent = (!secili.length ? 'Önce bölgeni seç. ' : `${n} yeşil. `) + (gorulen.length ? 'Okunan: ' + gorulen.join(', ') + '. ' : 'Etiket aranıyor. ') + bilgi;
}
const benim = g => g.bolge.some(b => secili.includes(b));
function ciz(l, o) {
  const f = Math.max(c.width, c.height) / 1280, yol = q => { x.beginPath(); q.forEach(p => x.lineTo(p[0] * o, p[1] * o)); x.closePath(); }; x.lineJoin = 'round';
  for (const g of l) {
    const b = benim(g); if (!b && (g.bolge.length || g.okuma < 4)) continue;
    const q = g.q; yol(q); x.lineWidth = 7 * f; x.strokeStyle = b ? '#19e36b' : '#ff8c1a';
    if (b && !g.kayip) { x.fillStyle = 'rgba(25,227,107,.35)'; x.fill(); } x.stroke(); if (!b) continue;
    x.font = `700 ${34 * f}px system-ui,Arial`; const s = g.bolge.find(a => secili.includes(a)).toLocaleUpperCase('tr'), w = x.measureText(s).width + 20 * f, px = Math.min(...q.map(p => p[0])) * o, py = Math.max(48 * f, Math.min(...q.map(p => p[1])) * o - 6 * f);
    x.fillStyle = '#19e36b'; x.fillRect(px, py - 44 * f, w, 44 * f); x.fillStyle = '#07150c'; x.fillText(s, px + 10 * f, py - 11 * f);
  }
}
// Okuma 15 sn yanıt vermezse (ör. çok çekirdek telefonda kilitlendi) tek çekirdekle yeniden başlat
function bekciKur() {
  clearTimeout(okumaBekci); okumaBekci = setTimeout(() => { cekirdek = 1; hazir = false; bekliyor = null; sorun = 'Okuma takıldı, tek çekirdekle yeniden başlatıldı'; const f = fotoBekle; fotoBekle = null; isciBaslat(); f?.(null); }, fotoBekle ? 45000 : 15000);
}
const ara = document.createElement('canvas');
async function kareAl(W, H) { // bazı telefonlarda videodan doğrudan görüntü alınamaz; o zaman tuvalden al
  if (!kareAl.tuval) try { const b = await createImageBitmap(v); if (b.width === W && b.height === H) return b; b.close(); kareAl.tuval = true; } catch { kareAl.tuval = true; }
  ara.width = W; ara.height = H; ara.getContext('2d').drawImage(v, 0, 0, W, H); return createImageBitmap(ara);
}

// Tek fotoğraf: telefonun kendi kamerası tam netlik ve çözünürlükle çeker, süre sınırı olmadan okunur
const bekle = ms => new Promise(r => setTimeout(r, ms));
async function fotoOku(e) {
  const dosya = e.target.files[0]; e.target.value = ''; if (!dosya) return;
  const yaz = (...l) => $('sonuc').replaceChildren(...l), p = (t, etiket = 'p') => { const q = document.createElement(etiket); q.textContent = t; return q; };
  const kapat = p('Kapat', 'button'); kapat.onclick = () => { $('foto').hidden = true; v.play().catch(() => {}); };
  $('foto').hidden = false; yaz(p('Okunuyor...'));
  try {
    const url = URL.createObjectURL(dosya), r = new Image(); r.src = url; await r.decode(); URL.revokeObjectURL(url);
    const o = Math.min(1, 4096 / Math.max(r.naturalWidth, r.naturalHeight)), W = Math.round(r.naturalWidth * o), H = Math.round(r.naturalHeight * o), f = $('fc'), fx = f.getContext('2d'), s = Math.min(1, 1400 / Math.max(W, H));
    f.width = W * s; f.height = H * s; fx.drawImage(r, 0, 0, f.width, f.height);
    for (let i = 0; (!hazir || bekliyor || fotoBekle) && i < 400; i++) await bekle(100);
    if (!hazir) throw Error('okuma bölümü hazır değil');
    let kume = [], bilinen = [], sure = 0;
    for (let tur = 0; tur < 2; tur++) { // ikinci turda okunamayanlar yan çevrilerek denenir
      ara.width = W; ara.height = H; ara.getContext('2d').drawImage(r, 0, 0, W, H); const bmp = await createImageBitmap(ara);
      const d = await new Promise(t => { fotoBekle = t; bekciKur(); isci.postMessage({ foto: true, bmp, bilinen, turler: [] }, [bmp]); });
      if (!d) throw Error('okuma takıldı, yeniden dene'); if (d.sorun) throw Error(d.sorun); sure += d.ms;
      for (const k of d.kume) { k.bolge = Object.entries(k.puan || {}).sort((a, b) => b[1] - a[1]).filter(q => q[1] >= .9).map(q => q[0]); const i = kume.findIndex(q => Math.hypot(q.c[0] - k.c[0], q.c[1] - k.c[1]) < 60); if (i < 0) kume.push(k); else if (k.bolge.length > kume[i].bolge.length) kume[i] = k; }
      if (kume.some(k => k.bolge.length)) break;
      bilinen = kume.map((k, no) => ({ no, q: k.q, c: k.c, alan: 1, eski: 9, okuma: 3, emin: false }));
    }
    fx.lineWidth = 6; const l = [];
    for (const k of kume.sort((a, b) => b.bolge.length - a.bolge.length)) {
      const b = k.bolge.some(b => secili.includes(b)); if (!k.bolge.length && k.satir < 3) continue;
      fx.strokeStyle = b ? '#19e36b' : k.bolge.length ? '#fff' : '#ff8c1a'; fx.beginPath(); k.q.forEach(p => fx.lineTo(p[0] * s, p[1] * s)); fx.closePath(); fx.stroke();
      if (k.bolge.length) l.push(p(k.bolge.join(', ') + (b ? ' (senin bölgen)' : ''), b ? 'b' : 'p'));
    }
    const yazi = kume.flatMap(k => k.okunan || []), boy = Math.max(0, ...kume.map(k => k.boy));
    yaz(...(l.length ? l : [p(yazi.length ? 'Yazı okundu ama listedeki bir bölge bulunamadı.' : 'Hiç yazı okunamadı.')]), p(`Okunan yazılar: ${yazi.slice(0, 40).join(' · ') || 'yok'}`), p(`${W}×${H}, en büyük yazı ${Math.round(boy)} piksel, ${(sure / 1000).toFixed(1).replace('.', ',')} sn, ${cekirdek} çekirdek`), kapat);
  } catch (h) { fotoBekle = null; yaz(p('Fotoğraf okunamadı: ' + h.message), kapat); }
}
document.querySelector('.fotoSec').onchange = fotoOku;
window.sure = () => fps;
window.durum = () => (takip?.kargolar || []).map(g => [g.no, g.bolge.join('+'), g.okuma, Math.round(g.q.reduce((t, p) => t + p[0], 0) / 4), Math.round(g.q.reduce((t, p) => t + p[1], 0) / 4), g.kayip]);
