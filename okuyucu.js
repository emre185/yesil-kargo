// Ayrı iş parçacığında yazı okuma (PP-OCRv3, onnxruntime-web). Görüntü telefondan çıkmaz.
import { dikdortgen, uzak, kumele, icinde, Eslestirici } from './cekirdek.js';
import * as ort from './ort/ort.wasm.bundle.min.mjs';
let det, rec, harf, es;
const cv = new OffscreenCanvas(1, 1), x = cv.getContext('2d', { willReadFrequently: true });
const cz = new OffscreenCanvas(1, 1), z = cz.getContext('2d', { willReadFrequently: true });

function tensor(d, W, H, ort_, std) { // BGR, CHW
  const f = new Float32Array(3 * W * H);
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) f[c * W * H + i] = (d[i * 4 + 2 - c] / 255 - ort_[c]) / std[c];
  return new ort.Tensor('float32', f, [1, 3, H, W]);
}
async function indir(yol, bitti) {
  const r = await fetch(yol); if (!r.ok) throw Error(yol + ' ' + r.status);
  const o = r.body.getReader(), p = []; let n = 0;
  for (;;) { const { done, value } = await o.read(); if (done) break; p.push(value); n += value.length; bitti(value.length); }
  const b = new Uint8Array(n); let i = 0; for (const q of p) { b.set(q, i); i += q.length; } return b;
}
async function basla(cekirdek) {
  ort.env.wasm.numThreads = cekirdek;
  let n = 0; const ilerle = k => { n += k; postMessage({ yuk: n }); };
  const [d, r, w, h] = await Promise.all([indir('model/det.onnx', ilerle), indir('model/rec.onnx', ilerle), indir('ort/ort-wasm-simd-threaded.wasm', ilerle), fetch('model/harfler.json').then(q => q.json())]);
  ort.env.wasm.wasmBinary = w; harf = h;
  det = await ort.InferenceSession.create(d); rec = await ort.InferenceSession.create(r);
  postMessage({ hazir: true });
}
let EN = 1280, BOY = 736, tur = 0, kucuk; // taranan birleşik görüntünün en büyük boyutu
const cr = new OffscreenCanvas(1, 1), y0 = cr.getContext('2d', { willReadFrequently: true });

// Etiket olabilecek yerler: küçük görüntüde sık kenar içeren (yazı, barkod) alanlar. Kara bant ve düz poşet elenir.
function adaylar(bmp) {
  const o = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * o), H = Math.round(bmp.height * o), B = 8, w = Math.floor(W / B), h = Math.floor(H / B);
  cr.width = W; cr.height = H; y0.drawImage(bmp, 0, 0, W, H); const d = y0.getImageData(0, 0, W, H).data, a = new Uint8Array(w * h), out = []; kucuk = { o, W, H, d };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let n = 0; for (let v = 0; v < B - 1; v++) for (let u = 0; u < B - 1; u++) { const p = ((j * B + v) * W + i * B + u) * 4 + 1; if (Math.abs(d[p] - d[p + 4]) + Math.abs(d[p] - d[p + W * 4]) > 40) n++; } a[j * w + i] = n; }
  // Bitişik kareleri toplar; ortaya dev bir parça çıkarsa (yığın) eşiği yükseltip etiketlere böler
  const parcala = (hucre, esik, R) => {
    const g = new Uint8Array(w * h), son = []; for (const s of hucre) if (a[s] > esik) g[s] = 1;
    for (const s of hucre) {
      if (!g[s]) continue; const l = [s]; g[s] = 0; let i0 = w, i1 = 0, j0 = h, j1 = 0;
      for (let k = 0; k < l.length; k++) { const i = l[k] % w, j = (l[k] - i) / w; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
        for (let v = Math.max(0, j - R); v <= Math.min(h - 1, j + R); v++) for (let u = Math.max(0, i - R); u <= Math.min(w - 1, i + R); u++) if (g[v * w + u]) { g[v * w + u] = 0; l.push(v * w + u); } }
      if (l.length < 6) continue;
      const alt = Math.max(i1 - i0, j1 - j0) * B > 340 && esik < 26 ? parcala(l, esik + 6, 1) : [];
      if (alt.length > 1) son.push(...alt); else if (l.length >= .3 * (i1 - i0 + 1) * (j1 - j0 + 1)) son.push({ l, i0, i1, j0, j1 }); // seyrek olan poşet kenarıdır
    }
    return son;
  };
  for (const { l, i0, i1, j0, j1 } of parcala([...a.keys()], 8, 2)) {
    // Eğim: kenar yönlerinin (yazı, çerçeve, barkod) 90 dereceye göre en sık olanı
    const yon = new Float32Array(45); let aci = 0; const buyuk = Math.max(i1 - i0, j1 - j0) * B / o > 1000;
    if (!buyuk) {
      for (const k of l) { const i = k % w, j = (k - i) / w; if (!i || !j) continue; for (let v = 0; v < B; v++) for (let u = 0; u < B; u++) { const p = ((j * B + v) * W + i * B + u) * 4 + 1, gx = d[p + 4] - d[p - 4], gy = d[p + W * 4] - d[p - W * 4], m = Math.abs(gx) + Math.abs(gy); if (m > 50) yon[Math.floor(((Math.atan2(gy, gx) * 180 / Math.PI + 360) % 90) / 2) % 45] += m; } }
      const y = yon.map((_, i) => yon[(i + 44) % 45] + 2 * yon[i] + yon[(i + 1) % 45]), t = y.reduce((a, b) => a + b), e = y.indexOf(Math.max(...y));
      if (y[e] > 1.7 * t / 45) aci = (e * 2 + 1) * Math.PI / 180; if (aci > Math.PI / 4) aci -= Math.PI / 2;
    }
    const cs = Math.cos(aci), sn = Math.sin(aci); let x0 = 1e9, x1 = -1e9, q0 = 1e9, q1 = -1e9;
    for (const k of l) { const i = k % w, j = (k - i) / w, x = (i + .5) * B / o, y = (j + .5) * B / o, a = x * cs + y * sn, b = -x * sn + y * cs; x0 = Math.min(x0, a); x1 = Math.max(x1, a); q0 = Math.min(q0, b); q1 = Math.max(q1, b); }
    const oa = (x0 + x1) / 2, ob = (q0 + q1) / 2; out.push({ cs, sn, cx: oa * cs - ob * sn, cy: oa * sn + ob * cs, w: x1 - x0 + 3 * B / o, h: q1 - q0 + 3 * B / o }); // merkez, eğim, boyut
  }
  return out;
}
// Adayları tek görüntüye dizer; hepsi sığana kadar büyükleri küçültür, küçükleri en çok 2 kat büyütür
function diz(l) {
  for (const tavan of [1100, 800, 620, 500, 400, 320, 0]) {
    let x = 0, y = 0, satir = 0, sigdi = true; const s = [];
    for (const r of l) {
      const o = Math.min(2, (tavan || 320) / Math.max(r.w, r.h), (BOY - 1) / r.h, EN / r.w), w = Math.ceil(r.w * o), h = Math.ceil(r.h * o);
      if (x + w > EN) { x = 0; y += satir + 12; satir = 0; } if (y + h > BOY) { sigdi = false; continue; }
      s.push({ ...r, o, ax: x, ay: y, aw: w, ah: h }); x += w + 12; satir = Math.max(satir, h);
    }
    if (sigdi || !tavan) return s;
  }
}
async function kutular(bmp, bilinen) { // {l: etiketler (bmp ölçeğinde), atlanan: bu tur bakılmayan bilinen kargolar}
  const atlanan = []; let l = adaylar(bmp); const ic = (r, c) => { const x = c[0] - r.cx, y = c[1] - r.cy; return Math.abs(x * r.cs + y * r.sn) < r.w / 2 && Math.abs(-x * r.sn + y * r.cs) < r.h / 2; };
  l = l.filter(r => { // yakında okunmuş, tek başına duran etiketi yeniden tarama
    const b = bilinen.filter(b => ic(r, b.c)); r.sira = b.length ? Math.min(...b.map(k => k.okuma)) + 1 : 0;
    if (b.length === 1 && b[0].emin && b[0].eski < 1.2 && r.w * r.h < 3 * b[0].alan) { atlanan.push(b[0].no); return false; }
    if (b.length === 1 && !b[0].emin && b[0].okuma % 4 === 3) [r.cs, r.sn, r.w, r.h] = [-r.sn, r.cs, r.h, r.w]; // okunamadıysa yan çevirip dene
    return true;
  });
  tur++;
  for (const r of [...l]) if (Math.max(r.w, r.h) > 1000) { // yığın: bütününe ek olarak her tur bir parçasına yakından bak
    const T = 760, nx = Math.ceil(r.w / (T * .8)), ny = Math.ceil(r.h / (T * .8)), n = tur % (nx * ny), i = n % nx, j = (n - i) / nx, w = Math.min(T, r.w), h = Math.min(T, r.h);
    l.push({ cs: 1, sn: 0, cx: r.cx - r.w / 2 + w / 2 + (nx > 1 ? (r.w - w) * i / (nx - 1) : 0), cy: r.cy - r.h / 2 + h / 2 + (ny > 1 ? (r.h - h) * j / (ny - 1) : 0), w, h, sira: r.sira, yakin: true });
  }
  l.sort((a, b) => a.sira - b.sira || b.h - a.h); const yer = diz(l);
  for (const b of bilinen) if (!yer.some(r => ic(r, b.c)) && l.some(r => ic(r, b.c))) atlanan.push(b.no); // sığmadı, sonraki tura
  if (!yer.length) return { l: [], atlanan };
  const W = EN, H = Math.max(64, Math.ceil(Math.max(...yer.map(r => r.ay + r.ah)) / 32) * 32);
  cv.width = W; cv.height = H; x.imageSmoothingQuality = 'high'; for (const r of yer) { // eğimi düzelterek yerleştir
    const R = Math.hypot(r.w, r.h) / 2, a = Math.max(0, r.cx - R), b = Math.max(0, r.cy - R), w = Math.min(bmp.width, r.cx + R) - a, h = Math.min(bmp.height, r.cy + R) - b;
    x.save(); x.beginPath(); x.rect(r.ax, r.ay, r.aw, r.ah); x.clip(); x.translate(r.ax + r.aw / 2, r.ay + r.ah / 2); x.scale(r.o, r.o); x.transform(r.cs, -r.sn, r.sn, r.cs, 0, 0); x.translate(-r.cx, -r.cy); x.drawImage(bmp, a, b, w, h, a, b, w, h); x.restore();
  }
  const px = x.getImageData(0, 0, W, H).data;
  const t = performance.now(), r = await det.run({ [det.inputNames[0]]: tensor(px, W, H, [.485, .456, .406], [.229, .224, .225]) });
  if ((performance.now() - t) * 1280 * 736 / (W * H) > 1100) { EN = 960; BOY = 544; } // yavaş telefon
  const p = r[det.outputNames[0]].data, gor = new Uint8Array(W * H), out = [];
  for (let s = 0; s < W * H; s++) {
    if (gor[s] || p[s] < .3) continue;
    const y = [s], sol = new Map(), sag = new Map(); gor[s] = 1; let top = 0;
    for (let i = 0; i < y.length; i++) { const q = y[i], a = q % W, b = (q - a) / W; top += p[q]; if (!(sol.get(b) <= a)) sol.set(b, a); if (!(sag.get(b) >= a)) sag.set(b, a);
      for (const [k, v] of [[q - 1, a > 0], [q + 1, a < W - 1], [q - W, b > 0], [q + W, b < H - 1]]) if (v && !gor[k] && p[k] >= .3) { gor[k] = 1; y.push(k); } }
    if (y.length < 20 || top / y.length < .5) continue;
    const pts = []; for (const [b, a] of sol) { const c = sag.get(b) + 1; pts.push([a, b], [c, b], [a, b + 1], [c, b + 1]); }
    let q = dikdortgen(pts).q; if (uzak(q[0], q[1]) < uzak(q[1], q[2])) q = [q[3], q[0], q[1], q[2]]; // uzun kenar satır yönü
    let w = uzak(q[0], q[1]), h = uzak(q[1], q[2]); if (h < 3) continue;
    const u = [(q[1][0] - q[0][0]) / w, (q[1][1] - q[0][1]) / w], n = [(q[3][0] - q[0][0]) / h, (q[3][1] - q[0][1]) / h], e = w * h * 1.6 / (2 * (w + h));
    q = q.map((c, i) => { const a = i === 0 || i === 3 ? -e : e, b = i < 2 ? -e : e; return [(c[0] + u[0] * a + n[0] * b) * 1, c[1] + u[1] * a + n[1] * b]; });
    if (q[1][0] < q[0][0] - 1e-6 && Math.abs(u[0]) > .3) q = [q[2], q[3], q[0], q[1]];
    out.push({ q, boy: uzak(q[1], q[2]), oran: uzak(q[0], q[1]) / uzak(q[1], q[2]), dik: Math.abs(u[0]) <= .5 });
  }
  // Satırları asıl görüntüye taşı; hangi parçadan geldiğine bakmadan aynı kâğıttakileri birleştir
  const sat = [];
  for (const r of yer.sort((a, b) => !!b.yakin - !!a.yakin)) {
    const don = p => { const a = (p[0] - r.ax - r.aw / 2) / r.o, b = (p[1] - r.ay - r.ah / 2) / r.o; return [a * r.cs - b * r.sn + r.cx, a * r.sn + b * r.cs + r.cy]; }, onceki = sat.length;
    for (const s of out) {
      const c = [(s.q[0][0] + s.q[2][0]) / 2, (s.q[0][1] + s.q[2][1]) / 2]; if (c[0] < r.ax || c[0] >= r.ax + r.aw || c[1] < r.ay || c[1] >= r.ay + r.ah) continue;
      const q = s.q.map(don), m = don(c); if (sat.slice(0, onceki).some(t => icinde(t.q, m))) continue; // başka parçada zaten var
      sat.push({ ...s, q, boy: s.boy / r.o });
    }
  }
  const { o: ko, W: kW, H: kH, d: kd } = kucuk, kg = new Uint8Array(kW * kH); for (let i = 0; i < kg.length; i++) kg[i] = (kd[i * 4] * 77 + kd[i * 4 + 1] * 150 + kd[i * 4 + 2] * 29) >> 8;
  const son = kumele(sat.map(s => ({ ...s, q: s.q.map(p => [p[0] * ko, p[1] * ko]), asil: s })), { g: kg, W: kW, H: kH }).map(k => ({ q: k.q.map(p => [p[0] / ko, p[1] / ko]), c: [k.c[0] / ko, k.c[1] / ko], satir: k.satir.map(s => s.asil) }));
  return { l: son, atlanan };
}
async function yazi(bmp, q, oran) {
  const W = Math.max(48, Math.min(480, Math.ceil(48 * oran))); cz.width = W; cz.height = 48;
  const ux = [(q[1][0] - q[0][0]) / W, (q[1][1] - q[0][1]) / W], uy = [(q[3][0] - q[0][0]) / 48, (q[3][1] - q[0][1]) / 48], d = ux[0] * uy[1] - ux[1] * uy[0];
  if (d <= 0) return ['', 0];
  const A = uy[1] / d, B = -ux[1] / d, C = -uy[0] / d, D = ux[0] / d; z.imageSmoothingQuality = 'high';
  z.setTransform(A, B, C, D, -(A * q[0][0] + C * q[0][1]), -(B * q[0][0] + D * q[0][1])); z.drawImage(bmp, 0, 0);
  const o = (await rec.run({ [rec.inputNames[0]]: tensor(z.getImageData(0, 0, W, 48).data, W, 48, [.5, .5, .5], [.5, .5, .5]) }))[rec.outputNames[0]];
  const [, T, C2] = o.dims; let s = '', son = 0, g = 0, n = 0;
  for (let t = 0; t < T; t++) { let m = 0, v = -1; for (let c = 0; c < C2; c++) { const k = o.data[t * C2 + c]; if (k > v) { v = k; m = c; } } if (m && m !== son) { s += harf[m - 1] ?? ' '; g += v; n++; } son = m; }
  return n ? [s, g / n] : ['', 0];
}
const ters = q => [q[2], q[3], q[0], q[1]];
onmessage = async e => {
  if (e.data.basla) return basla(e.data.basla).catch(h => postMessage({ hata: String(h.message || h) }));
  if (e.data.bolgeler) { es = new Eslestirici(e.data.bolgeler, e.data.ozel); return; }
  const { bmp, bilinen, turler, foto } = e.data, t = performance.now(), out = []; let atlanan = [], sorun = '';
  try {
    const { l, atlanan: a0 } = await kutular(bmp, bilinen), t1 = performance.now(); let n = 0; atlanan = a0;
    for (const k of l) { const b = bilinen.find(b => icinde(b.q, k.c) || icinde(k.q, b.c)); k.sira = b ? (b.emin ? 100 : 0) + b.okuma : 0; k.emin = b?.emin; k.boy = Math.max(...k.satir.map(s => s.boy)); }
    l.sort((a, b) => a.sira - b.sira || b.boy - a.boy); // önce hiç okunmamış etiketler
    for (const k of l) {
      let puan = null; // emin olunanlar yalnızca boş vakitte yeniden okunur; süre dolarsa kalanlar sonraki tura kalır
      if (!n || (!k.emin && (foto || performance.now() - t1 < 600))) {
        puan = {}; k.okunan = []; let m = 0;
        for (const s of k.satir.filter(s => s.oran < 11).sort((a, b) => b.boy - a.boy).slice(0, 18)) {
          n++; m++; let [a, g] = await yazi(bmp, s.q, s.oran); if (g < .7 && (s.dik || g < .55) && s.oran > 2) { const [b, h] = await yazi(bmp, ters(s.q), s.oran); if (h > g) { a = b; g = h; } }
          if (g > .5) k.okunan.push(a);
          if (g > .5) for (const [b, p] of Object.entries(es.oku([a]))) puan[b] = (puan[b] || 0) + p;
          const d = Object.entries(puan).map(([b, p]) => [es.tur.get(b), p]), var_ = (t, k) => d.some(([a, p]) => a === t && p >= k);
          // Seçilen türlerin hepsi görüldüyse dur; seçim yoksa herhangi bir bölge yeter
          if (turler.length ? turler.every(t => var_(t, 2) || (t === 'ilçe' && m > 7 && var_('il', 2) && !var_('ilçe', 1))) : d.some(([t, p]) => p >= 2 && (t === 'ilçe' || m > 5))) break;
        }
      }
      out.push({ q: k.q, c: k.c, satir: k.satir.length, puan, boy: k.boy, okunan: foto ? k.okunan : undefined });
    }
  } catch (h) { console.error(h); sorun = String(h?.message || h); }
  bmp.close(); postMessage({ foto, sorun, kume: out, atlanan, ms: performance.now() - t });
};
