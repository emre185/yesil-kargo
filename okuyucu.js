// Ayrı iş parçacığında yazı okuma (PP-OCRv3, onnxruntime-web). Görüntü telefondan çıkmaz.
import * as ort from './ort/ort.wasm.bundle.min.mjs';
ort.env.wasm.numThreads = 1;
let det, rec, harf;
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
async function satirlar(bmp) { // etiket içindeki yazı satırlarının kutuları
  const W = 480, H = Math.max(32, Math.min(960, Math.round(bmp.height / bmp.width * W / 32) * 32));
  cv.width = W; cv.height = H; x.drawImage(bmp, 0, 0, W, H);
  const o = await det.run({ [det.inputNames[0]]: tensor(x.getImageData(0, 0, W, H).data, W, H, [.485, .456, .406], [.229, .224, .225]) });
  const p = o[det.outputNames[0]].data, gor = new Uint8Array(W * H), out = [];
  for (let s = 0; s < W * H; s++) {
    if (gor[s] || p[s] < .3) continue;
    const y = [s]; gor[s] = 1; let x0 = W, x1 = 0, y0 = H, y1 = 0, top = 0;
    for (let i = 0; i < y.length; i++) { const q = y[i], a = q % W, b = (q - a) / W; top += p[q]; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
      for (const [k, v] of [[q - 1, a > 0], [q + 1, a < W - 1], [q - W, b > 0], [q + W, b < H - 1]]) if (v && !gor[k] && p[k] >= .3) { gor[k] = 1; y.push(k); } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (h < 3 || w < 6 || top / y.length < .5) continue;
    const e = w * h * 1.6 / (2 * (w + h)); // DB "unclip" karşılığı
    out.push({ x: (x0 - e) / W, y: (y0 - e) / H, w: (w + 2 * e) / W, h: (h + 2 * e) / H, oran: (w + 2 * e) / (h + 2 * e) });
  }
  return out;
}
async function yazi(bmp, k) {
  const W = Math.max(48, Math.min(480, Math.ceil(48 * k.oran))); cz.width = W; cz.height = 48;
  z.fillStyle = '#fff'; z.fillRect(0, 0, W, 48); z.drawImage(bmp, k.x * bmp.width, k.y * bmp.height, k.w * bmp.width, k.h * bmp.height, 0, 0, W, 48);
  const o = (await rec.run({ [rec.inputNames[0]]: tensor(z.getImageData(0, 0, W, 48).data, W, 48, [.5, .5, .5], [.5, .5, .5]) }))[rec.outputNames[0]];
  const [, T, C] = o.dims; let s = '', son = 0, g = 0, n = 0;
  for (let t = 0; t < T; t++) { let m = 0, v = -1; for (let c = 0; c < C; c++) { const q = o.data[t * C + c]; if (q > v) { v = q; m = c; } } if (m && m !== son) { s += harf[m - 1] ?? ' '; g += v; n++; } son = m; }
  return n && g / n > .5 ? s : '';
}
onmessage = async e => {
  if (e.data.basla) return basla().catch(h => postMessage({ hata: String(h.message || h) }));
  const { no, bmp } = e.data, t = performance.now(), out = [];
  try { for (const k of (await satirlar(bmp)).filter(k => k.oran < 11).sort((a, b) => b.h - a.h).slice(0, 7)) { const s = await yazi(bmp, k); if (s) out.push(s); } }
  catch (h) { console.error(h); }
  bmp.close(); postMessage({ no, satirlar: out, ms: performance.now() - t });
};
