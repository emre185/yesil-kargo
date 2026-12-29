// Eşleştirme, etiket bulma ve takip. program/kargo.py ile aynı mantık.
export const sade = s => s.replace(/[ıİşŞğĞüÜöÖçÇâÂ]/g, c => 'iIsSgGuUoOcCaA'['ıİşŞğĞüÜöÖçÇâÂ'.indexOf(c)]).toUpperCase().replace(/[^A-Z0-9/\- ]/g, '').trim();

// Python difflib.SequenceMatcher.ratio karşılığı
function ortak(a, b) {
  let en = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    let k = 0; while (i + k < a.length && a[i + k] === b[j + k] && j + k < b.length) k++;
    if (k > en) { en = k; x = i; y = j; }
  }
  return en ? en + ortak(a.slice(0, x), b.slice(0, y)) + ortak(a.slice(x + en), b.slice(y + en)) : 0;
}
export const benzer = (a, b) => 2 * ortak(a, b) / (a.length + b.length);

export class Eslestirici {
  constructor(v) {
    this.bolgeler = Object.keys(v.bolgeler);
    this.adlar = new Map(Object.entries(v.bolgeler).flatMap(([b, l]) => l.map(a => [sade(a).replace(/ /g, ''), b])));
    this.kodlar = v.kodlar || {};
    this.yok = new Set((v.karistirma || []).map(sade));
  }
  ad(yazi) {
    const t = sade(yazi).replace(/ /g, '');
    if (this.adlar.has(t)) return this.adlar.get(t);
    if (this.yok.has(t) || t.length < 5 || t.length > 20) return null;
    const p = [...this.adlar.keys()].filter(a => a.length > 4).map(a => [benzer(t, a), a]).sort((x, y) => y[0] - x[0]);
    return p[0] && p[0][0] >= .76 && p[0][0] - (p[1]?.[0] ?? 0) >= .08 ? this.adlar.get(p[0][1]) : null;
  }
  // Kişi ve sokak adları sayılmaz: satırın tamamı bölge, "ilçe / il" veya TR-KOD olmalı
  oku(satirlar) {
    const puan = {};
    for (const s of satirlar) {
      const t = sade(s), m = t.match(/TR-?([A-Z]{3})-/);
      const b = m ? this.kodlar[m[1]] : this.ad(t.split('/').pop());
      if (b) puan[b] = (puan[b] || 0) + 1;
    }
    return puan;
  }
}

// Nokta kümesinin en küçük döndürülmüş dikdörtgeni: {q: 4 köşe (sol üstten saat yönünde), alan}
function dikdortgen(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const don = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const yari = l => { const h = []; for (const p of l) { while (h.length > 1 && don(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const h = [...yari(pts), ...yari([...pts].reverse())];
  let en = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of h) { const x = p[0] * u[0] + p[1] * u[1], y = -p[0] * u[1] + p[1] * u[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const alan = (x1 - x0) * (y1 - y0);
    if (!en || alan < en.alan) en = { alan, q: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x * u[0] - y * u[1], x * u[1] + y * u[0]]) };
  }
  if (!en) return null;
  const k = en.q.map(p => p[0] + p[1]), s = k.indexOf(Math.min(...k));
  en.q = [0, 1, 2, 3].map(i => en.q[(s + i) % 4]);
  return en;
}
const orta = q => [0, 1].map(i => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4);
export const uzak = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Beyaz, dört köşeli etiketler. d: RGBA piksel; dönen koordinatlar aynı ölçekte.
export function etiketleriBul(d, W, H) {
  const N = W * H, g = new Uint8Array(N), his = new Uint32Array(256);
  for (let i = 0, j = 0; i < N; i++, j += 4) { g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; his[g[i]]++; }
  let top = 0, wb = 0, sb = 0, enV = -1, esik = 145; // ışığa göre eşik (Otsu)
  for (let i = 0; i < 256; i++) top += i * his[i];
  for (let i = 0; i < 256; i++) { wb += his[i]; if (!wb || wb === N) continue; sb += i * his[i]; const v = wb * (N - wb) * (sb / wb - (top - sb) / (N - wb)) ** 2; if (v > enV) { enV = v; esik = i; } }
  esik = Math.max(110, Math.min(165, esik));
  const m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = g[i] > esik ? 1 : 0;
  const r = Math.max(1, Math.round(W / 280)), sut = (a, deg) => { // kapama: yazıların açtığı delikleri doldur
    const o = new Uint8Array(N), z = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 1 - deg; for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) if (a[y * W + k] === deg) { v = deg; break; } o[y * W + x] = v; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 1 - deg; for (let k = Math.max(0, y - r); k <= Math.min(H - 1, y + r); k++) if (o[k * W + x] === deg) { v = deg; break; } z[y * W + x] = v; }
    return z;
  };
  const a = sut(sut(m, 1), 0), yig = new Int32Array(N), out = [];
  for (let s = 0; s < N; s++) {
    if (a[s] !== 1) continue;
    let n = 1, bas = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; yig[0] = s; a[s] = 2; const sol = new Map(), sag = new Map();
    while (bas < n) {
      const p = yig[bas++], x = p % W, y = (p - x) / W;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (!(sol.get(y) <= x)) sol.set(y, x); if (!(sag.get(y) >= x)) sag.set(y, x);
      if (x && a[p - 1] === 1) { a[p - 1] = 2; yig[n++] = p - 1; } if (x < W - 1 && a[p + 1] === 1) { a[p + 1] = 2; yig[n++] = p + 1; }
      if (y && a[p - W] === 1) { a[p - W] = 2; yig[n++] = p - W; } if (y < H - 1 && a[p + W] === 1) { a[p + W] = 2; yig[n++] = p + W; }
    }
    if (n < N * .002 || n > N * .5) continue;
    let dolu = 0; const pts = [];
    for (const [y, x] of sol) { const e = sag.get(y); dolu += e - x + 1; pts.push([x, y], [e + 1, y], [x, y + 1], [e + 1, y + 1]); }
    const k = dikdortgen(pts); if (!k) continue;
    const kenar = x0 <= 1 || y0 <= 1 || x1 >= W - 2 || y1 >= H - 2;
    out.push({ q: k.q, c: orta(k.q), alan: dolu, tam: dolu / k.alan > .8 && !kenar });
  }
  return out;
}

const icinde = (q, p) => { let r = false; for (let i = 0, j = 3; i < 4; j = i++) if (q[i][1] > p[1] !== q[j][1] > p[1] && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) r = !r; return r; };
const medyan = l => l.sort((a, b) => a - b)[l.length >> 1];
let say = 0;

export class Kargo {
  constructor(e, v) { Object.assign(this, { no: ++say, c: e.c, v, alan: e.alan, kayip: 0, yas: 0, puan: {}, okuma: 0, bolge: null, sonraki: 0, okunuyor: false }); this.sekil = e.q.map(p => [p[0] - e.c[0], p[1] - e.c[1]]); }
  get q() { return this.sekil.map(p => [p[0] + this.c[0], p[1] + this.c[1]]); }
  oy(puan) {
    this.okuma++;
    for (const b in this.puan) this.puan[b] *= .9;
    for (const b in puan) this.puan[b] = (this.puan[b] || 0) + puan[b];
    const s = Object.entries(this.puan).sort((a, b) => b[1] - a[1]);
    if (s[0]?.[1] >= 2.5 && (!s[1] || s[0][1] >= 2 * s[1][1])) this.bolge = s[0][0];
    else if (s.length > 1) this.bolge = null; // çelişki: yeşil yakma
  }
}

// Zaman saniye cinsinden: telefonda kare hızı değişkendir, hızlar piksel/saniye tutulur
export class Takipci {
  constructor(bekle = 1.5) { this.bekle = bekle; this.kargolar = []; this.hiz = [0, 0]; this.t = null; }
  adim(et, W, H, t) {
    const dt = this.t === null ? 0 : Math.min(.5, t - this.t); this.t = t;
    const aday = [], K = this.kargolar, ki = new Set(), ei = new Set();
    K.forEach((k, i) => {
      const v = k.kayip ? this.hiz : k.v; k.tahmin = [k.c[0] + v[0] * dt, k.c[1] + v[1] * dt];
      const en = uzak(k.sekil[0], k.sekil[1]);
      et.forEach((e, j) => { const d = uzak(e.c, k.tahmin), o = e.alan / k.alan; if (e.tam && d < en * (k.yas > 2 ? .45 : .8) && o > .65 && o < 1.5) aday.push([d, i, j]); });
    });
    for (const [, i, j] of aday.sort((a, b) => a[0] - b[0])) {
      if (ki.has(i) || ei.has(j)) continue; ki.add(i); ei.add(j);
      const k = K[i], e = et[j], s = Math.max(.001, dt + k.kayip), v = [(e.c[0] - k.c[0]) / s, (e.c[1] - k.c[1]) / s];
      if (!k.kayip) k.v = k.yas ? [.7 * k.v[0] + .3 * v[0], .7 * k.v[1] + .3 * v[1]] : v; else k.v = [...this.hiz];
      k.c = e.c; k.sekil = e.q.map(p => [p[0] - e.c[0], p[1] - e.c[1]]); k.alan = e.alan; k.kayip = 0; k.yas++;
    }
    const h = [...ki].map(i => K[i]).filter(k => k.yas > 2);
    if (h.length) this.hiz = [medyan(h.map(k => k.v[0])), medyan(h.map(k => k.v[1]))];
    K.forEach((k, i) => { if (!ki.has(i)) { k.c = k.tahmin; k.kayip += dt; } });
    et.forEach((e, j) => { if (e.tam && !ei.has(j) && !K.some(k => icinde(k.q, e.c))) K.push(new Kargo(e, [...this.hiz])); });
    this.kargolar = K.filter(k => { const x = k.q.map(p => p[0]), y = k.q.map(p => p[1]); return k.kayip <= this.bekle && Math.max(...x) > 0 && Math.min(...x) < W && Math.max(...y) > 0 && Math.min(...y) < H; });
    return this.kargolar;
  }
  // Sıradaki okunacak kargo: önce hiç okunmamışlar, sonra emin olunmayanlar, en son saniyede bir kontrol
  siradaki(t) {
    return this.kargolar.filter(k => !k.kayip && k.yas > 0 && !k.okunuyor && t >= k.sonraki)
      .sort((a, b) => !!a.bolge - !!b.bolge || a.okuma - b.okuma || a.no - b.no)[0];
  }
}
