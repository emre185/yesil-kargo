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

// Önbellek devreye girsin ki büyük dosyalar yalnızca bir kez insin (en çok 4 sn bekle)
if ('serviceWorker' in navigator) {
  const s = navigator.serviceWorker;
  await Promise.race([new Promise(r => setTimeout(r, 4000)), s.register('sw.js').then(() => s.controller || new Promise(r => s.addEventListener('controllerchange', r, { once: true }))).catch(() => {})]);
}
const isci = new Worker('okuyucu.js', { type: 'module' });
isci.onerror = () => { $('hata').textContent = 'Okuma bölümü başlatılamadı. Tarayıcını güncelleyip yeniden dene.'; };
isci.onmessage = ({ data: d }) => {
  if (d.yuk) $('kamera').textContent = `Hazırlanıyor %${Math.min(99, Math.round(d.yuk / YUK * 100))}`;
  else if (d.hazir) { hazir = true; $('kamera').disabled = false; $('kamera').textContent = 'Kamerayı aç'; }
  else if (d.hata) $('hata').textContent = 'Yüklenemedi: ' + d.hata;
  else {
    ms = ms ? .6 * ms + .4 * d.ms : d.ms; const { hedef, o } = bekliyor; bekliyor = null; if (hedef !== takip) return;
const kucult = l => l.map(p => p * o); hedef.sonuc(d.kume.map(e => ({ ...e, q: e.q.map(kucult), c: kucult(e.c) })), es);
    const y = [...new Set(hedef.kargolar.flatMap(k => k.bolge))]; if (y.join() !== gorulen.join()) { gorulen = y; if (!$('ara').value) dugmeler(); }
  }
};
isci.postMessage({ bolgeler: veri, ozel });
isci.postMessage({ basla: true });

$('kamera').onclick = async () => {
  try {
    v.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
    await ac();
  } catch (h) { $('hata').textContent = h.name === 'NotAllowedError' ? 'Kamera izni verilmedi. Tarayıcı ayarlarından bu sayfaya kamera izni ver.' : 'Kamera açılamadı: ' + h.message; }
};
$('dosya').onchange = async e => { const f = e.target.files[0]; if (!f) return; v.srcObject = null; v.src = URL.createObjectURL(f); try { await ac(); } catch { $('hata').textContent = 'Bu video açılamadı.'; } };
async function ac() { await v.play(); $('bas').hidden = true; $('bas').style.display = 'none'; takip = null; if (!acik) { acik = true; siradaki(); } navigator.wakeLock?.request('screen').catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (acik && !document.hidden) { v.play().catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {}); } });

let sonV = -1;
const siradaki = () => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(kare) : requestAnimationFrame(kare); // yalnızca yeni kare gelince çalış
function kare(simdi, bilgisi) {
  siradaki();
  const W = v.videoWidth, H = v.videoHeight; if (!W || (!bilgisi && v.currentTime === sonV)) return; sonV = v.currentTime;
  const t = simdi / 1000; fps = fps * .9 + .1 / Math.max(.001, t - son); son = t;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; const o = 480 / Math.max(W, H); k.width = Math.round(W * o); k.height = Math.round(H * o); takip = null; }
  takip ||= new Takipci(k.width, k.height);
  x.drawImage(v, 0, 0, W, H); kx.drawImage(c, 0, 0, k.width, k.height);
  const o = W / k.width, l = takip.kare(kx.getImageData(0, 0, k.width, k.height).data, t);
  if (hazir && !bekliyor) { bekliyor = { hedef: takip, o: 1 / o }; takip.yakala(); const turler = [...new Set(secili.map(b => es.tur.get(b)))], bilinen = l.map(g => { const q = g.q.map(p => [p[0] * o, p[1] * o]); return { q, c: [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], emin: g.bolge.length > 0 && (g.okuma > 2 || turler.every(t => g.bolge.some(b => es.tur.get(b) === t))), okuma: g.okuma }; });
    createImageBitmap(c).then(bmp => isci.postMessage({ bmp, bilinen, turler }, [bmp]), () => { bekliyor = null; }); }
  ciz(l, o);
  const n = l.filter(benim).length, bilgi = `${fps.toFixed(0)} kare/sn, okuma ${ms ? (ms / 1000).toFixed(1).replace('.', ',') : '-'} sn`;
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
