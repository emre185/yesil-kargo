#!/usr/bin/env python3
"""Banttaki kargolardan seçilen bölgeye gidenleri videoda yeşil işaretler.

    python kargo.py video.mp4 --bolge Adana
    python kargo.py video.mp4 --bolge Adana --bolge Mersin -o sonuc.mp4
"""
import argparse, csv, difflib, json, re, subprocess, sys
from pathlib import Path
import cv2
import numpy as np

YESIL, TURUNCU = (107, 227, 25), (26, 140, 255)  # BGR
BURASI = Path(__file__).parent


def sade(s):
    """Türkçe harfleri sadeleştirir: 'İzmir' -> 'IZMIR'. OCR zaten çoğunu düşürüyor."""
    s = s.translate(str.maketrans("ıİşŞğĞüÜöÖçÇâÂ", "iIsSgGuUoOcCaA")).upper()
    return re.sub(r"[^A-Z0-9/\- ]", "", s).strip()


class Eslestirici:
    """Etikette okunan satırlardan bölgeyi bulur."""

    def __init__(self, yol=BURASI / "bolgeler.json"):
        v = json.loads(Path(yol).read_text(encoding="utf-8"))
        self.bolgeler = list(v["bolgeler"])
        self.adlar = {sade(a): b for b, l in v["bolgeler"].items() for a in l}
        self.kodlar = {k.upper(): b for k, b in v.get("kodlar", {}).items()}
        self.yok = {sade(k) for k in v.get("karistirma", [])}

    def ad(self, yazi):
        t = sade(yazi).replace(" ", "")
        if t in self.adlar:
            return self.adlar[t]
        if t in self.yok or len(t) < 5:  # Van, Muş, Ordu gibi kısa adlar yalnızca birebir
            return None
        p = sorted(((difflib.SequenceMatcher(None, t, a).ratio(), a) for a in self.adlar if len(a) > 4), reverse=True)
        return self.adlar[p[0][1]] if p[0][0] >= .76 and p[0][0] - p[1][0] >= .08 else None

    def oku(self, satirlar):
        """{bölge: puan}. Kişi ve sokak adları (Can Aydın, Ankara Cad.) sayılmaz: yalnızca
        satırın tamamı bölge ise, 'ilçe / il' biçimindeyse veya TR-KOD varsa puan verilir."""
        puan = {}
        for s in satirlar:
            t = sade(s)
            m = re.search(r"TR-?([A-Z]{3})-", t)
            b = self.kodlar.get(m[1]) if m else self.ad(t.rsplit("/", 1)[-1])
            if b:
                puan[b] = puan.get(b, 0) + 1
        return puan


def etiketleri_bul(kare):
    """Karedeki beyaz, dört köşeli etiketleri döndürür (köşeler: sol üstten saat yönünde)."""
    H, W = kare.shape[:2]
    gri = cv2.GaussianBlur(cv2.cvtColor(kare, cv2.COLOR_BGR2GRAY), (3, 3), 0)
    k = max(3, W // 140) | 1
    maske = cv2.morphologyEx((gri > 145).astype("uint8") * 255, cv2.MORPH_CLOSE, np.ones((k, k)))
    out = []
    for c in cv2.findContours(maske, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        alan = cv2.contourArea(c)
        if not W * H * .002 < alan < W * H * .5:
            continue
        x, y, w, h = cv2.boundingRect(c)
        kenar = x <= 1 or y <= 1 or x + w >= W - 1 or y + h >= H - 1
        r = cv2.minAreaRect(c)
        dolu = alan / max(1, r[1][0] * r[1][1])
        q = cv2.boxPoints(r)
        q = q[np.argsort(np.arctan2(*(q - q.mean(0)).T[::-1]))]
        q = np.roll(q, -int(np.argmin(q.sum(1))), 0)
        out.append(dict(q=q.astype(np.float32), c=q.mean(0), alan=alan, tam=dolu > .8 and not kenar))
    return out


def duzlestir(kare, q, gen=640):
    w = np.linalg.norm(q[1] - q[0]); h = np.linalg.norm(q[3] - q[0])
    H = int(np.clip(gen * h / max(w, 1), 80, 1400))
    M = cv2.getPerspectiveTransform(q, np.float32([[0, 0], [gen, 0], [gen, H], [0, H]]))
    e = cv2.warpPerspective(kare, M, (gen, H), flags=cv2.INTER_CUBIC)
    return cv2.rotate(e, cv2.ROTATE_90_CLOCKWISE) if H > gen * 1.15 else e


class Kargo:
    say = 0

    def __init__(self, e, v):
        Kargo.say += 1
        self.no, self.c, self.v = Kargo.say, e["c"].copy(), v.copy()
        self.sekil, self.alan = e["q"] - e["c"], e["alan"]
        self.kayip, self.yas, self.puan, self.okuma, self.bolge, self.sonraki = 0, 0, {}, 0, None, 0

    @property
    def q(self):
        return (self.sekil + self.c).astype(np.float32)

    def oy(self, puan):
        self.okuma += 1
        for b in self.puan:
            self.puan[b] *= .9
        for b, p in puan.items():
            self.puan[b] = self.puan.get(b, 0) + p
        s = sorted(self.puan.items(), key=lambda t: -t[1])
        if s and s[0][1] >= 2.5 and (len(s) == 1 or s[0][1] >= 2 * s[1][1]):
            self.bolge = s[0][0]
        elif len(s) > 1:
            self.bolge = None  # çelişki varsa yeşil yakma, yeniden oku


class Takipci:
    """Etiketi birkaç kez okur, sonra kargoyu takip eder. Önü kapanırsa bant hızıyla ilerletir."""

    def __init__(self, okuyucu, esles, fps, bekle=1.5):
        self.okuyucu, self.esles, self.fps, self.bekle = okuyucu, esles, fps, bekle
        self.kargolar, self.biten, self.hiz, self.n, self.ocr = [], [], np.zeros(2), 0, 0

    def adim(self, kare):
        H, W = kare.shape[:2]
        et = etiketleri_bul(kare)
        aday = []
        for i, k in enumerate(self.kargolar):
            k.tahmin = k.c + (k.v if k.kayip == 0 else self.hiz)
            en = np.linalg.norm(k.sekil[1] - k.sekil[0])
            for j, e in enumerate(et):
                d = np.linalg.norm(e["c"] - k.tahmin)
                if e["tam"] and d < en * (.45 if k.yas > 2 else .8) and .65 < e["alan"] / k.alan < 1.5:
                    aday.append((d, i, j))
        ki, ei = set(), set()
        for d, i, j in sorted(aday):
            if i in ki or j in ei:
                continue
            ki.add(i); ei.add(j)
            k, e = self.kargolar[i], et[j]
            v = (e["c"] - k.c) / (k.kayip + 1)
            k.v = v if k.yas == 0 else .7 * k.v + .3 * v
            k.c, k.sekil, k.alan, k.kayip = e["c"], e["q"] - e["c"], e["alan"], 0
            k.yas += 1
        hizlar = [self.kargolar[i].v for i in ki if self.kargolar[i].yas > 2]
        if hizlar:
            self.hiz = np.median(hizlar, 0)
        for i, k in enumerate(self.kargolar):
            if i not in ki:
                k.c, k.kayip = k.tahmin, k.kayip + 1
        for j, e in enumerate(et):
            icinde = any(cv2.pointPolygonTest(k.q, tuple(map(float, e["c"])), False) >= 0 for k in self.kargolar)
            if e["tam"] and j not in ei and not icinde:
                self.kargolar.append(Kargo(e, self.hiz))
        kalan = []
        for k in self.kargolar:
            q = k.q
            disarda = q[:, 0].max() < 0 or q[:, 0].min() > W or q[:, 1].max() < 0 or q[:, 1].min() > H
            (self.biten if disarda or k.kayip > self.bekle * self.fps else kalan).append(k)
        self.kargolar = kalan
        for k in self.kargolar:
            if k.kayip == 0 and self.n >= k.sonraki:
                sonuc, _ = self.okuyucu(duzlestir(kare, k.q))
                self.ocr += 1
                k.oy(self.esles.oku([s[1] for s in sonuc or []]))
                # Emin olana kadar sık, sonra saniyede bir kontrol için oku
                k.sonraki = self.n + int(self.fps if k.bolge else min(self.fps, 2 + k.okuma))
        self.n += 1
        return self.kargolar


def ciz(kare, kargolar, secili):
    f = max(.5, kare.shape[1] / 1600)
    ust = kare.copy()
    benim = [k for k in kargolar if k.bolge in secili]
    for k in benim:
        cv2.fillPoly(ust, [k.q.astype(int)], YESIL)
    kare = cv2.addWeighted(ust, .35, kare, .65, 0)
    for k in kargolar:
        if k.bolge is None and k.okuma >= 6:  # defalarca okundu, sonuç yok: elle kontrol
            cv2.polylines(kare, [k.q.astype(int)], True, TURUNCU, max(2, int(5 * f)), cv2.LINE_AA)
    for k in benim:
        q = k.q.astype(int)
        cv2.polylines(kare, [q], True, YESIL, max(2, int(7 * f)), cv2.LINE_AA)
        t = sade(k.bolge)
        (w, h), _ = cv2.getTextSize(t, 0, 1.1 * f, max(1, int(2.5 * f)))
        x, y = int(q[:, 0].min()), max(h + 16, int(q[:, 1].min()) - 8)
        cv2.rectangle(kare, (x, y - h - 14), (x + w + 16, y), YESIL, -1)
        cv2.putText(kare, t, (x + 8, y - 7), 0, 1.1 * f, (12, 21, 7), max(1, int(2.5 * f)), cv2.LINE_AA)
    return kare


class Yazici:
    """Telefonda da açılan H.264 mp4 yazar."""

    def __init__(self, yol, w, h, fps):
        import imageio_ffmpeg
        self.w, self.h = w // 2 * 2, h // 2 * 2
        self.p = subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
            "-s", f"{self.w}x{self.h}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "21",
            "-movflags", "+faststart", str(yol)], stdin=subprocess.PIPE)

    def yaz(self, k):
        self.p.stdin.write(np.ascontiguousarray(k[:self.h, :self.w]).tobytes())

    def bitir(self):
        self.p.stdin.close()
        if self.p.wait():
            raise RuntimeError("Video yazılamadı")


def isle(video, secili, cikti, her_kare=None):
    from rapidocr_onnxruntime import RapidOCR
    es = Eslestirici()
    ad = {sade(b): b for b in es.bolgeler}
    bilinmeyen = [s for s in secili if sade(s) not in ad]
    if bilinmeyen:
        raise SystemExit("Bölge listesinde yok: " + ", ".join(bilinmeyen))
    secili = {ad[sade(s)] for s in secili}
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise SystemExit(f"Video açılamadı: {video}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    t, y = Takipci(RapidOCR(), es, fps), None
    while True:
        ok, kare = cap.read()
        if not ok:
            break
        if max(kare.shape[:2]) > 1920:  # 4K'yı küçült
            o = 1920 / max(kare.shape[:2])
            kare = cv2.resize(kare, None, fx=o, fy=o, interpolation=cv2.INTER_AREA)
        ks = t.adim(kare)
        if her_kare:
            her_kare(t.n - 1, ks)
        y = y or Yazici(cikti, kare.shape[1], kare.shape[0], fps)
        y.yaz(ciz(kare, ks, secili))
    if not y:
        raise SystemExit("Videodan kare okunamadı")
    y.bitir()
    hepsi = sorted(t.biten + t.kargolar, key=lambda k: k.no)
    hepsi = [k for k in hepsi if k.yas > 2]
    with open(Path(cikti).with_suffix(".csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["kargo", "bölge", "yeşil", "okuma sayısı"])
        w.writerows([k.no, k.bolge or "OKUNAMADI", "evet" if k.bolge in secili else "", k.okuma] for k in hepsi)
    return t, hepsi


if __name__ == "__main__":
    a = argparse.ArgumentParser(description="Seçilen bölgenin kargolarını videoda yeşil işaretler")
    a.add_argument("video")
    a.add_argument("--bolge", action="append", required=True, help="birden fazla kez yazılabilir")
    a.add_argument("-o", "--cikti")
    p = a.parse_args()
    c = p.cikti or str(Path(p.video).with_name(Path(p.video).stem + "-yesil.mp4"))
    t, h = isle(p.video, p.bolge, c)
    print(f"{t.n} kare, {len(h)} kargo, {sum(k.bolge is None for k in h)} okunamadı")
    for k in h:
        print(f"  {k.no:3} {k.bolge or 'OKUNAMADI'}")
    print("Video:", c)
