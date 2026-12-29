import { Eslestirici, Takipci, etiketleriBul, sade, uzak } from './cekirdek.js';
const $ = i => document.getElementById(i), v = $('v'), c = $('c'), x = c.getContext('2d');
const k = document.createElement('canvas'), kx = k.getContext('2d', { willReadFrequently: true });
const YUK = 27.98e6; // model + çalıştırıcı boyutu, ilerleme yüzdesi için
let es, takip = new Takipci(), secili = ['Adana'], hazir = false, acik = false, bekleyen = null, ms = 0, fps = 0, son = 0;
try { const s = JSON.parse(localStorage.getItem('bolgeler')); if (s?.length) secili = s; } catch {}

es = new Eslestirici(await (await fetch('bolgeler.json')).json());
secili = secili.filter(b => es.bolgeler.includes(b));
function dugmeler() {
  const a = sade($('ara').value);
  const l = a ? es.bolgeler.filter(b => sade(b).includes(a)).sort((p, q) => sade(q).startsWith(a) - sade(p).startsWith(a)) : [...secili, ...es.bolgeler.filter(b => !secili.includes(b))];
  $('sat').replaceChildren(...l.map(b => { const d = document.createElement('button'), s = secili.includes(b); d.textContent = b; d.className = s ? 'sec' : ''; d.setAttribute('aria-pressed', s);
    d.onclick = () => { secili = s ? secili.filter(q => q !== b) : [...secili, b]; try { localStorage.setItem('bolgeler', JSON.stringify(secili)); } catch {} $('ara').value = ''; dugmeler(); $('sat').scrollLeft = 0; }; return d; }));
}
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
    const g = bekleyen; bekleyen = null; ms = ms ? .7 * ms + .3 * d.ms : d.ms;
    g.okunuyor = false; g.oy(es.oku(d.satirlar)); g.sonraki = performance.now() / 1000 + (g.bolge ? 1 : Math.min(1, .05 * g.okuma));
  }
};
isci.postMessage({ basla: true });

$('kamera').onclick = async () => {
  try {
    v.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
    await ac();
  } catch (h) { $('hata').textContent = h.name === 'NotAllowedError' ? 'Kamera izni verilmedi. Tarayıcı ayarlarından bu sayfaya kamera izni ver.' : 'Kamera açılamadı: ' + h.message; }
};
$('dosya').onchange = async e => { const f = e.target.files[0]; if (!f) return; v.srcObject = null; v.src = URL.createObjectURL(f); try { await ac(); } catch { $('hata').textContent = 'Bu video açılamadı.'; } };
async function ac() { await v.play(); $('bas').hidden = true; $('bas').style.display = 'none'; takip = new Takipci(); if (!acik) { acik = true; requestAnimationFrame(kare); } navigator.wakeLock?.request('screen').catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (acik && !document.hidden) { v.play().catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {}); } });

let sonV = -1;
function kare(simdi) {
  requestAnimationFrame(kare);
  const W = v.videoWidth, H = v.videoHeight; if (!W || v.currentTime === sonV) return; sonV = v.currentTime;
  const t = performance.now() / 1000; fps = fps * .9 + .1 / Math.max(.001, t - son); son = t;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; const o = 480 / Math.max(W, H); k.width = Math.round(W * o); k.height = Math.round(H * o); takip = new Takipci(); }
  x.drawImage(v, 0, 0, W, H); kx.drawImage(c, 0, 0, k.width, k.height);
  const o = W / k.width, l = takip.adim(etiketleriBul(kx.getImageData(0, 0, k.width, k.height).data, k.width, k.height), k.width, k.height, t);
  if (hazir && !bekleyen) { const g = takip.siradaki(t); if (g) oku(g, o); }
  ciz(l, o);
  $('durum').textContent = `${l.filter(g => secili.includes(g.bolge)).length} yeşil, ekranda ${l.length} kargo. ${fps.toFixed(0)} kare/sn, okuma ${ms ? (ms / 1000).toFixed(2).replace('.', ',') : '-'} sn`;
}
function oku(g, o) { // etiketi düzleştirip okuyucuya yolla
  const q = g.q, en = uzak(q[0], q[1]), boy = uzak(q[0], q[3]), dik = boy > en * 1.15, W = 640, H = Math.round(W * (dik ? en / boy : boy / en));
  const e = new OffscreenCanvas(W, Math.max(64, H)), y = e.getContext('2d'), a = dik ? q[3] : q[0], b = dik ? q[0] : q[1], d = dik ? q[2] : q[3];
  const ux = [(b[0] - a[0]) * o / W, (b[1] - a[1]) * o / W], uy = [(d[0] - a[0]) * o / H, (d[1] - a[1]) * o / H], det = ux[0] * uy[1] - ux[1] * uy[0]; if (!det) return;
  const A = uy[1] / det, B = -ux[1] / det, C = -uy[0] / det, D = ux[0] / det;
  y.setTransform(A, B, C, D, -(A * a[0] * o + C * a[1] * o), -(B * a[0] * o + D * a[1] * o)); y.drawImage(c, 0, 0);
  const bmp = e.transferToImageBitmap(); bekleyen = g; g.okunuyor = true; isci.postMessage({ no: g.no, bmp }, [bmp]);
}
function ciz(l, o) {
  const f = Math.max(c.width, c.height) / 1280, yol = q => { x.beginPath(); q.forEach(p => x.lineTo(p[0] * o, p[1] * o)); x.closePath(); }; x.lineJoin = 'round';
  for (const g of l) {
    const benim = secili.includes(g.bolge); if (!benim && (g.bolge || g.okuma < 4)) continue;
    const q = g.q; yol(q); x.lineWidth = 7 * f; x.strokeStyle = benim ? '#19e36b' : '#ff8c1a';
    if (benim) { x.fillStyle = 'rgba(25,227,107,.35)'; x.fill(); } x.stroke(); if (!benim) continue;
    x.font = `700 ${34 * f}px system-ui,Arial`; const s = g.bolge.toLocaleUpperCase('tr'), w = x.measureText(s).width + 20 * f, px = Math.min(...q.map(p => p[0])) * o, py = Math.max(48 * f, Math.min(...q.map(p => p[1])) * o - 6 * f);
    x.fillStyle = '#19e36b'; x.fillRect(px, py - 44 * f, w, 44 * f); x.fillStyle = '#07150c'; x.fillText(s, px + 10 * f, py - 11 * f);
  }
}
window.durum = () => takip.kargolar.map(g => [g.no, g.bolge, g.okuma]);
