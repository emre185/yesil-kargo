"""Doğru cevabı bilinen yapay bant videosu üretir ve programı ölçer.
    python olcum.py etiketler.jpg [hız piksel/kare] [çıktı adı] [pozlama: karenin kaçta kaçı, 0.25 = 1/120 sn]"""
import sys, json, cv2, numpy as np
from kargo import etiketleri_bul, duzlestir, isle, Yazici
AD = ["İstanbul","Ankara","İzmir","Bursa","Antalya","Kocaeli","Adana","Gaziantep","Konya","Mersin","Samsun","Trabzon","Eskişehir","Kayseri","Balıkesir","Diyarbakır","Sakarya","Denizli","Aydın","Manisa"]
foto = cv2.imread(sys.argv[1]); hiz = float(sys.argv[2]) if len(sys.argv) > 2 else 6; adi = sys.argv[3] if len(sys.argv) > 3 else "test"
poz = float(sys.argv[4]) if len(sys.argv) > 4 else .25
e = [x for x in etiketleri_bul(foto) if x["tam"]]
e.sort(key=lambda x: x["c"][1]); e = [x for i in range(0, len(e), 4) for x in sorted(e[i:i+4], key=lambda x: x["c"][0])]
assert len(e) == 20, len(e)
resim = dict(zip(AD, [duzlestir(foto, x["q"], 230) for x in e]))
R = np.random.default_rng(4); W, H, FPS = 1280, 720, 30
sira = ["Ankara","Adana","Bursa","Mersin","Adana","Aydın","Adana","Denizli"]
paket = [dict(ad=a, x=-170 - i * 215, y=[205, 500][i % 2] + R.uniform(-35, 35), a=R.uniform(-22, 22)) for i, a in enumerate(sira)]
kapak = [1, 6]  # bu Adana kargolarının önünden bir kol/kutu geçer
N = int((W + 340 + 215 * len(sira)) / hiz); y = Yazici(adi + ".mp4", W, H, FPS); gercek = []
for n in range(N):
    k = np.full((H, W, 3), (48, 45, 43), np.uint8)
    for x in range(int(n * hiz) % 80 - 80, W, 80): cv2.line(k, (x, 0), (x, H), (62, 58, 56), 2)
    kare = []
    for i, p in enumerate(paket):
        x = p["x"] + n * hiz; im = resim[p["ad"]]; h, w = im.shape[:2]
        if not -250 < x < W + 250: continue
        def don(ww, hh):
            t = np.deg2rad(p["a"]); r = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]])
            return (np.float32([[-ww, -hh], [ww, -hh], [ww, hh], [-ww, hh]]) / 2 @ r + (x, p["y"])).astype(np.float32)
        cv2.fillPoly(k, [don(w + 80, h + 80).astype(int)], (22, 20, 20)); q = don(w, h)
        M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), q)
        m = cv2.warpPerspective(np.full((h, w), 255, np.uint8), M, (W, H)); k[m > 127] = cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_CUBIC)[m > 127]
        kare.append(dict(i=i, ad=p["ad"], q=q))
    ort = np.zeros((H, W), np.uint8)
    for i in kapak:
        p = paket[i]; t0 = (480 - p["x"]) / hiz; d = n - t0  # yaklaşık 1 sn kapanma
        if -25 < d < 25: cv2.ellipse(ort, (int(p["x"] + n * hiz), int(p["y"] + (abs(d) > 15) * (abs(d) - 15) * np.sign(d) * 34)), (175, 125), 0, 0, 360, 255, -1)
    k[ort > 0] = (70, 95, 150)
    for g in kare:
        m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [g["q"].astype(int)], 1); tam = abs(cv2.contourArea(g["q"])); g["acik"] = float(((m > 0) & (ort == 0)).sum() / tam); g["ekranda"] = float(m.sum() / tam)
    b = max(1, round(hiz * poz)); k = cv2.filter2D(k, -1, np.ones((1, b)) / b)  # hareket bulanıklığı
    k = np.clip(k + R.normal(0, 5, k.shape), 0, 255).astype(np.uint8); y.yaz(k); gercek.append(kare)
y.bitir()
S = dict(yesil_dogru=0, yesil_yanlis=0, adana_kare=0, adana_yesil=0, kapali_kare=0, kapali_yesil=0); ilk = {}; ids = {}
def bak(n, ks):
    kul = set()
    for t in ks:
        d = [(np.linalg.norm(g["q"].mean(0) - t.c), g) for g in gercek[n]]
        g = min(d, key=lambda z: z[0]) if d else (1e9, None)
        if g[0] < 60: ids.setdefault(g[1]["i"], set()).add(t.no)
        if t.bolge == "Adana":
            if g[0] < 60 and g[1]["ad"] == "Adana": S["yesil_dogru"] += 1; kul.add(g[1]["i"]); ilk.setdefault(g[1]["i"], n)
            else: S["yesil_yanlis"] += 1
    for g in gercek[n]:
        if g["ad"] != "Adana" or g["ekranda"] < .99: continue
        g0 = ilk.setdefault(("giris", g["i"]), n)
        if g["acik"] < .5: S["kapali_kare"] += 1; S["kapali_yesil"] += g["i"] in kul
        else: S["adana_kare"] += 1; S["adana_yesil"] += g["i"] in kul
import time; t0 = time.time()
t, h = isle(adi + ".mp4", ["Adana"], adi + "-yesil.mp4", bak)
S["yanma_gecikmesi_kare"] = [ilk[i] - ilk[("giris", i)] for i in range(len(sira)) if sira[i] == "Adana" and i in ilk]
S["kimlik_degisen"] = sum(len(v) > 1 for v in ids.values()); S["kargo"] = f"{len(h)}/{len(sira)}"
S["okunan"] = [k.bolge for k in h]; S["dogru_sira"] = [k.bolge for k in h] == sira
S["ocr"] = t.ocr; S["islem_fps"] = round(t.n / (time.time() - t0), 1); print(hiz, json.dumps(S, ensure_ascii=False))
