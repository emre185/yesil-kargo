// Ayrı iş parçacığında yazı okuma (PP-OCRv3, onnxruntime-web). Görüntü telefondan çıkmaz.
import { dikdortgen, uzak, kumele, icinde, Eslestirici } from './cekirdek.js';
import * as ort from './ort/ort.wasm.bundle.min.mjs';
ort.env.wasm.numThreads = 1;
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
async function basla() {
  let n = 0; const ilerle = k => { n += k; postMessage({ yuk: n }); };
  const [d, r, w, h] = await Promise.all([indir('model/det.onnx', ilerle), indir('model/rec.onnx', ilerle), indir('ort/ort-wasm-simd-threaded.wasm', ilerle), fetch('model/harfler.json').then(q => q.json())]);
  ort.env.wasm.wasmBinary = w; harf = h;
  det = await ort.InferenceSession.create(d); rec = await ort.InferenceSession.create(r);
  postMessage({ hazir: true });
}
let UZUN = 960;
async function kutular(bmp) { // karedeki yazı satırları: döndürülmüş dikdörtgenler (bmp ölçeğinde)
  const o = UZUN / Math.max(bmp.width, bmp.height), W = Math.round(bmp.width * o / 32) * 32, H = Math.round(bmp.height * o / 32) * 32, sx = bmp.width / W, sy = bmp.height / H;
  cv.width = W; cv.height = H; x.drawImage(bmp, 0, 0, W, H); const t = performance.now();
  const px = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H); for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
  const r = await det.run({ [det.inputNames[0]]: tensor(px, W, H, [.485, .456, .406], [.229, .224, .225]) });
  if (performance.now() - t > 900 && UZUN > 640) UZUN -= 160; // yavaş telefonda daha küçük görüntüyle devam et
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
    q = q.map((c, i) => { const a = i === 0 || i === 3 ? -e : e, b = i < 2 ? -e : e; return [(c[0] + u[0] * a + n[0] * b) * sx, (c[1] + u[1] * a + n[1] * b) * sy]; });
    if (q[1][0] < q[0][0] - 1e-6 && Math.abs(u[0]) > .3) q = [q[2], q[3], q[0], q[1]];
    out.push({ q, boy: uzak(q[1], q[2]), oran: uzak(q[0], q[1]) / uzak(q[1], q[2]), dik: Math.abs(u[0]) <= .5 });
  }
  const olcek = (l, a, b) => l.map(p => [p[0] * a, p[1] * b]); // kümeleme küçük görüntüde yapılır
  return kumele(out.map(s => ({ ...s, q: olcek(s.q, 1 / sx, 1 / sy), asil: s })), { g, W, H }).map(k => ({ q: olcek(k.q, sx, sy), c: [k.c[0] * sx, k.c[1] * sy], satir: k.satir.map(s => s.asil) }));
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
  if (e.data.basla) return basla().catch(h => postMessage({ hata: String(h.message || h) }));
  if (e.data.bolgeler) { es = new Eslestirici(e.data.bolgeler, e.data.ozel); return; }
  const { bmp, bilinen, turler } = e.data, t = performance.now(), out = [];
  try {
    const l = await kutular(bmp), t1 = performance.now(); let n = 0;
    for (const k of l) { const b = bilinen.find(b => icinde(b.q, k.c) || icinde(k.q, b.c)); k.sira = b ? (b.emin ? 100 : 0) + b.okuma : 0; k.emin = b?.emin; k.boy = Math.max(...k.satir.map(s => s.boy)); }
    l.sort((a, b) => a.sira - b.sira || b.boy - a.boy); // önce hiç okunmamış etiketler
    for (const k of l) {
      let puan = null; // emin olunanlar yalnızca boş vakitte yeniden okunur; süre dolarsa kalanlar sonraki tura kalır
      if (!n || (!k.emin && performance.now() - t1 < 600)) {
        puan = {}; let m = 0;
        for (const s of k.satir.filter(s => s.oran < 11).sort((a, b) => b.boy - a.boy).slice(0, 18)) {
          n++; m++; let [a, g] = await yazi(bmp, s.q, s.oran); if (g < .7 && (s.dik || g < .55) && s.oran > 2) { const [b, h] = await yazi(bmp, ters(s.q), s.oran); if (h > g) { a = b; g = h; } }
          if (g > .5) for (const [b, p] of Object.entries(es.oku([a]))) puan[b] = (puan[b] || 0) + p;
          const d = Object.entries(puan).map(([b, p]) => [es.tur.get(b), p]);
const var_ = (t, k) => d.some(([a, p]) => a === t && p >= k); // seçilen türlerin hepsi görüldüyse dur
          if (turler.length && turler.every(t => var_(t, 2) || (t === 'ilçe' && m > 7 && var_('il', 2) && !var_('ilçe', 1)))) break;
        }
      }
      out.push({ q: k.q, c: k.c, satir: k.satir.length, puan });
    }
  } catch (h) { console.error(h); }
  bmp.close(); postMessage({ kume: out, ms: performance.now() - t });
};
