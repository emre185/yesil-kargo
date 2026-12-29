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
  constructor(v, ozel = []) {
    this.tur = new Map(); this.adlar = new Map();
    const ekle = (o, tur) => { for (const [b, l] of Object.entries(o)) { this.tur.set(b, tur); for (const a of l) this.adlar.set(sade(a).replace(/ /g, ''), b); } };
    ekle(v.bolgeler, 'il'); ekle(v.ilceler || {}, 'ilçe'); for (const o of ozel) if (!this.tur.has(o)) ekle({ [o]: [o] }, 'özel');
    this.kodlar = v.kodlar || {}; this.yok = new Set((v.karistirma || []).map(sade));
  }
  get bolgeler() { return [...this.tur.keys()]; }
  ad(yazi, kesin) { // kesin: yalnızca birebir
    const t = sade(yazi).replace(/ /g, '');
    if (this.adlar.has(t)) return this.adlar.get(t);
    if (kesin || this.yok.has(t) || t.length < 5 || t.length > 20) return null;
    const p = [...this.adlar.keys()].filter(a => a.length > 4).map(a => [benzer(t, a), a]).sort((x, y) => y[0] - x[0]);
    return p[0] && (t.length > 6 || t.length === p[0][1].length) && p[0][0] >= .76 && p[0][0] - (p[1]?.[0] ?? 0) >= .08 ? this.adlar.get(p[0][1]) : null;
  }
  // Kişi ve sokak adları sayılmaz: satırın tamamı bölge, "ilçe / il" veya TR-KOD olmalı
  oku(satirlar) {
    const puan = {};
    for (const s of satirlar) {
      const t = sade(s), m = t.match(/TR-?([A-Z]{3})-/);
      const a = t.split('/').pop(), k = m ? this.kodlar[m[1]] : this.ad(a, true), b = k || (m ? null : this.ad(a));
      if (b) puan[b] = (puan[b] || 0) + (k ? 1 : .5); // benzetme yarım kanıttır
    }
    return puan;
  }
}

// Nokta kümesinin en küçük döndürülmüş dikdörtgeni: {q: 4 köşe (sol üstten saat yönünde), alan}
export function dikdortgen(pts) {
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
export const icinde = (q, p) => { let r = false; for (let i = 0, j = 3; i < 4; j = i++) if (q[i][1] > p[1] !== q[j][1] > p[1] && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) r = !r; return r; };
const medyan = l => l.sort((a, b) => a - b)[l.length >> 1];

// Satırları, en uzun satırın yönünde saran dikdörtgen
function yonlu(l) {
  const a = l.reduce((m, s) => uzak(s.q[0], s.q[1]) > uzak(m.q[0], m.q[1]) ? s : m).q, L = uzak(a[0], a[1]) || 1, u = [(a[1][0] - a[0][0]) / L, (a[1][1] - a[0][1]) / L];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const s of l) for (const p of s.q) { const x = p[0] * u[0] + p[1] * u[1], y = -p[0] * u[1] + p[1] * u[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x * u[0] - y * u[1], x * u[1] + y * u[0]]), t = q.map(p => p[0] + p[1]), i = t.indexOf(Math.min(...t));
  return [0, 1, 2, 3].map(j => q[(i + j) % 4]);
}

// Birbirine yakın veya aynı açık renkli kâğıt üzerindeki yazı satırlarını tek etikette toplar. gri: {g, W, H}
export function kumele(satir, gri) {
  const boy = s => Math.min(uzak(s.q[0], s.q[1]), uzak(s.q[1], s.q[2])), n = satir.map((s, i) => i), kok = i => n[i] === i ? i : n[i] = kok(n[i]);
  const parca = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  const ara = (a, b) => { let m = 1e9; for (const [u, v] of [[a, b], [b, a]]) for (const p of u) { if (icinde(v, p)) return 0; for (let i = 0; i < 4; i++) m = Math.min(m, parca(p, v[i], v[(i + 1) % 4])); } return m; };
  const ton = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= gri.W || y >= gri.H ? 0 : gri.g[y * gri.W + x]; };
  const kenar = s => { let m = 0; for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) for (const t of [.1, .3, .5, .7, .9]) m = Math.max(m, ton(s.q[i][0] + (s.q[j][0] - s.q[i][0]) * t, s.q[i][1] + (s.q[j][1] - s.q[i][1]) * t)); return m; };
  const kagit = gri ? satir.map(kenar) : [];
  // İki satırın en yakın noktaları arasında koyu alan yoksa aynı kâğıttadır
  const ayni = (i, j) => {
    const nk = s => [0, 1, 2, 3].flatMap(a => [0, .25, .5, .75].map(t => [0, 1].map(e => s.q[a][e] + (s.q[(a + 1) % 4][e] - s.q[a][e]) * t)));
    let en = 1e9, p, r; for (const a of nk(satir[i])) for (const b of nk(satir[j])) { const d = uzak(a, b); if (d < en) { en = d; p = a; r = b; } }
    const esik = .6 * Math.min(kagit[i], kagit[j]), n = Math.ceil(en); let koyu = 0;
    for (let k = 0; k <= n; k++) if (ton(p[0] + (r[0] - p[0]) * k / (n || 1), p[1] + (r[1] - p[1]) * k / (n || 1)) < esik) koyu++;
    return koyu <= Math.max(1, n * .1);
  };
  for (let i = 0; i < satir.length; i++) for (let j = 0; j < i; j++) {
    if (kok(i) === kok(j)) continue; const d = ara(satir[i].q, satir[j].q), b = Math.max(boy(satir[i]), boy(satir[j]));
    if (d < 1.2 * b || (gri && d < 7 * b && ayni(i, j))) n[kok(i)] = kok(j);
  }
  const g = new Map(); satir.forEach((s, i) => { const k = kok(i); g.has(k) || g.set(k, []); g.get(k).push(s); });
  return [...g.values()].map(l => { const q = yonlu(l); return { satir: l, q, c: orta(q) }; });
}

// Görüntüdeki belirgin noktaları kareden kareye izler (blok eşleme, iki ölçek)
export class Iz {
  constructor(W, H) { this.W = W; this.H = H; this.g = null; }
  yeni(rgba) {
    const { W, H } = this, g = new Uint8Array(W * H), w = W >> 2, h = H >> 2, k = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) t += g[(y * 4 + a) * W + x * 4 + b]; k[y * w + x] = t >> 4; }
    this.og = this.g; this.ok = this.k; this.g = g; this.k = k;
  }
  noktalar() {
    const { W, H, g } = this, out = [], B = 10;
    for (let y = 8; y < H - 8 - B; y += B) for (let x = 8; x < W - 8 - B; x += B) {
      let en = 0, q = null;
      for (let b = y; b < y + B; b += 2) for (let a = x; a < x + B; a += 2) {
        let sx = 0, sy = 0; for (let v = -2; v <= 2; v += 2) for (let u = -2; u <= 2; u += 2) { const i = (b + v) * W + a + u; sx += Math.abs(g[i + 1] - g[i - 1]); sy += Math.abs(g[i + W] - g[i - W]); }
        const m = Math.min(sx, sy); if (m > en) { en = m; q = [a, b]; }
      }
      if (en > 90) out.push({ x: q[0], y: q[1], vx: 0, vy: 0 });
    }
    return out;
  }
  static ara(o, n, W, H, x, y, tx, ty, R, P) {
    let en = 1e9, bx = 0, by = 0; if (x < P || y < P || x >= W - P || y >= H - P) return null;
    for (let v = ty - R; v <= ty + R; v++) for (let u = tx - R; u <= tx + R; u++) {
      if (u < P || v < P || u >= W - P || v >= H - P) continue; let s = 0;
      for (let b = -P; b <= P && s < en; b++) for (let a = -P; a <= P; a++) s += Math.abs(o[(y + b) * W + x + a] - n[(v + b) * W + u + a]);
      if (s < en) { en = s; bx = u; by = v; }
    }
    return en < 1e9 ? [bx, by, en / (2 * P + 1) ** 2] : null;
  }
  // v: piksel/saniye. Önce hızına göre beklenen yerde arar, bulamazsa (kare atladıysa) daha geniş bakar.
  izle(p, dt, hiz = [0, 0]) {
    if (!this.og) return true; const { W, H } = this, w = W >> 2, h = H >> 2, x = Math.round(p.x), y = Math.round(p.y), kx = x >> 2, ky = y >> 2;
    const dene = (u, v, R) => {
      const k = Iz.ara(this.ok, this.k, w, h, kx, ky, Math.round((x + u * dt) / 4), Math.round((y + v * dt) / 4), R, 3); if (!k) return null;
      const a = Iz.ara(this.og, this.g, W, H, x, y, x + (k[0] - kx) * 4, y + (k[1] - ky) * 4, 4, 4); return a && a[2] <= 20 ? a : null;
    };
    const a = dene(p.vx, p.vy, 3) || dene(...hiz, 3) || dene(0, 0, dt > .06 ? 12 : 6); if (!a) return false;
    p.dx = a[0] - x; p.dy = a[1] - y; p.vx = p.dx / dt; p.vy = p.dy / dt; p.x = a[0]; p.y = a[1]; return true;
  }
}

let say = 0;
export class Kargo {
  constructor(q) { Object.assign(this, { no: ++say, q, nokta: [], puan: {}, okuma: 0, gormeyen: 0, kayip: 0, bolge: [] }); }
  oy(puan, tur) {
    this.okuma++; if (!Object.keys(puan).length) return; // boş okuma eski kanıtı silmez
    for (const b in this.puan) this.puan[b] *= .85;
    for (const b in puan) this.puan[b] = Math.min(8, (this.puan[b] || 0) + puan[b]);
    // Her tür (il, ilçe, özel) kendi içinde yarışır; en az iki kanıt gerekir, çelişkide yanmaz
    this.bolge = []; const s = Object.entries(this.puan).sort((a, b) => b[1] - a[1]);
    for (const t of ['ilçe', 'il']) { const l = s.filter(([b]) => tur.get(b) === t); if (l[0]?.[1] >= 1.8 && (!l[1] || l[0][1] >= 2 * l[1][1])) this.bolge.push(l[0][0]); }
    this.bolge.push(...s.filter(([b, p]) => tur.get(b) === 'özel' && p >= 1.8).map(l => l[0]));
  }
}

export class Takipci {
  constructor(W, H) { this.W = W; this.H = H; this.iz = new Iz(W, H); this.kargolar = []; this.bekleyen = null; this.hiz = [0, 0]; this.yol = [0, 0]; this.sure = 0; this.t = null; }
  kare(rgba, t) {
    const dt = this.t === null ? .03 : Math.max(.005, Math.min(.5, t - this.t)); this.t = t; this.iz.yeni(rgba);
    if (this.bekleyen) this.bekleyen = this.bekleyen.filter(p => this.iz.izle(p, dt, this.hiz));
    const h = [];
    for (const k of this.kargolar) {
      k.nokta = k.nokta.filter(p => this.iz.izle(p, dt, this.hiz));
      if (k.nokta.length >= 3) {
        const mx = medyan(k.nokta.map(p => p.dx)), my = medyan(k.nokta.map(p => p.dy));
        k.nokta = k.nokta.filter(p => Math.abs(p.dx - mx) < 3 && Math.abs(p.dy - my) < 3); k.kayip = 0; h.push([mx, my]);
        k.q = k.q.map(p => [p[0] + mx, p[1] + my]);
      } else { k.nokta = []; k.kayip += dt; k.q = k.q.map(p => [p[0] + this.hiz[0] * dt, p[1] + this.hiz[1] * dt]); }
    }
    if (h.length) { this.yol = [0, 1].map(i => .93 * this.yol[i] + medyan(h.map(v => v[i]))); this.sure = .93 * this.sure + dt; this.hiz = this.yol.map(y => y / this.sure); }
    this.kargolar = this.kargolar.filter(k => { const c = orta(k.q); return k.kayip < 2 && k.gormeyen < 3 && c[0] > -20 && c[1] > -20 && c[0] < this.W + 20 && c[1] < this.H + 20; });
    return this.kargolar;
  }
  yakala() { this.tYakala = this.t; this.bekleyen = this.iz.noktalar().map(p => ({ ...p, x0: p.x, y0: p.y })); }
  // Okuma bitince etiketler, o arada ne kadar kaydıysa oraya taşınır. kume: yakalama anındaki konumlar
  sonuc(kume, es, atlanan = []) {
    const gorulen = new Set(), b = this.bekleyen || []; this.bekleyen = null;
    for (const e of kume) {
      const okundu = !!e.puan, puan = e.puan || {}; if (!Object.keys(puan).length && (!okundu || e.satir < 5) && !this.kargolar.some(k => icinde(k.q, e.c) || icinde(e.q, orta(k.q)))) continue;
      const genis = e.q.map(p => { const d = uzak(p, e.c) || 1; return [0, 1].map(i => p[i] + (p[i] - e.c[i]) / d * 6); }); // sınırın hemen dışı da kâğıttır
      let n = b.filter(p => icinde(genis, [p.x0, p.y0])), q;
      if (n.length >= 3) { const dx = medyan(n.map(p => p.x - p.x0)), dy = medyan(n.map(p => p.y - p.y0)); n = n.filter(p => Math.abs(p.x - p.x0 - dx) < 8 && Math.abs(p.y - p.y0 - dy) < 8).sort(() => Math.random() - .5).slice(0, 40); q = e.q.map(p => [p[0] + dx, p[1] + dy]); }
      else { // okuma sırasında önü kapandı veya çıktı: bant hızıyla kaydır, tahmini say
        if (!Object.keys(puan).length) continue; n = []; const g = this.t - this.tYakala; q = e.q.map(p => [p[0] + this.hiz[0] * g, p[1] + this.hiz[1] * g]);
        const c = orta(q); if (c[0] < 0 || c[1] < 0 || c[0] > this.W || c[1] > this.H) continue;
      }
      const c = orta(q); let k = [...this.kargolar].sort((a, b) => uzak(orta(a.q), c) - uzak(orta(b.q), c)).find(k => !gorulen.has(k) && (icinde(k.q, c) || icinde(q, orta(k.q))));
      const alan = q => uzak(q[0], q[1]) * uzak(q[1], q[2]), parca = k && alan(q) < .5 * alan(k.q);
      if (parca && !Object.keys(puan).length) { gorulen.add(k); k.gormeyen = 0; continue; } // etiketin küçük parçası: konumu bozma
      if (k && k.bolge.length && Object.keys(puan).length && !k.bolge.some(a => puan[a])) { k.uyusmaz = (k.uyusmaz || 0) + 1; if (k.kayip || k.uyusmaz > 1) { this.kargolar = this.kargolar.filter(a => a !== k); k = null; } } // başka kargo: eski yeşili ona geçirme
      else if (k) k.uyusmaz = 0;
      if (!k && !okundu) continue;
      if (!k) { k = new Kargo(q); this.kargolar.push(k); }
      if ((n.length && !(parca && k.nokta.length)) || !k.nokta.length) { k.q = q; k.nokta = n; k.kayip = n.length ? 0 : .01; } k.gormeyen = 0; k.son = this.tYakala; gorulen.add(k); if (okundu) k.oy(puan, es.tur);
    }
    for (const k of this.kargolar) if (!gorulen.has(k) && !k.kayip && !atlanan.includes(k.no) && k.son < this.tYakala) k.gormeyen++;
  }
}
