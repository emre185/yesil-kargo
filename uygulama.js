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
let isci, cekirdek = self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2)) : 1, bekci;
function isciBaslat() {
  isci?.terminate(); isci = new Worker('okuyucu.js', { type: 'module' });
  const tekle = m => { clearTimeout(bekci); if (cekirdek > 1 && !hazir) { cekirdek = 1; isciBaslat(); } else $('hata').textContent = m; }; // çok çekirdek açılamazsa tek çekirdekle dene
  isci.onerror = () => tekle('Okuma bölümü başlatılamadı. Tarayıcını güncelleyip yeniden dene.');
  isci.onmessage = ({ data: d }) => {
    if (d.yuk) { $('kamera').textContent = `Hazırlanıyor %${Math.min(99, Math.round(d.yuk / YUK * 100))}`; clearTimeout(bekci); bekci = setTimeout(() => tekle('Hazırlık takıldı. Sayfayı yenile.'), 25000); }
    else if (d.hazir) { clearTimeout(bekci); hazir = true; $('kamera').disabled = false; $('kamera').textContent = 'Kamerayı aç'; }
    else if (d.hata) tekle('Yüklenemedi: ' + d.hata);
    else {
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
  if (hazir && !bekliyor) {
    bekliyor = { hedef: takip, o: 1 / o }; takip.yakala(); const turler = [...new Set(secili.map(b => es.tur.get(b)))];
    const bilinen = l.map(g => { const q = g.q.map(p => [p[0] * o, p[1] * o]); return { no: g.no, q, c: [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], alan: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), eski: t - (g.son ?? 0), okuma: g.okuma, emin: g.bolge.length > 0 && (g.okuma > 2 || turler.every(t => g.bolge.some(b => es.tur.get(b) === t))) }; });
    createImageBitmap(v).then(bmp => isci.postMessage({ bmp, bilinen, turler }, [bmp]), () => { bekliyor = null; }); // tam çözünürlük yalnızca okumaya gider
  }
  x.clearRect(0, 0, cw, ch);
  ciz(l, cw / k.width);
  const n = l.filter(benim).length, bilgi = `${fps.toFixed(0)} kare/sn, okuma ${ms ? (ms / 1000).toFixed(1).replace('.', ',') : '-'} sn, ${W}×${H}, ${cekirdek} çekirdek`;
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
window.sure = () => fps;
window.durum = () => (takip?.kargolar || []).map(g => [g.no, g.bolge.join('+'), g.okuma, Math.round(g.q.reduce((t, p) => t + p[0], 0) / 4), Math.round(g.q.reduce((t, p) => t + p[1], 0) / 4), g.kayip]);
