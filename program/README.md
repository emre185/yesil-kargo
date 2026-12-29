# Yeşil kargo: video sürümü

Bant videosundaki etiketleri okur, seçilen bölgenin kargolarını yeşil işaretler. Okunamayanlar turuncu olur.

    pip install -r requirements.txt
    python kargo.py video.mp4 --bolge Adana

Çıktı: `video-yesil.mp4` ve kargo listesi `video-yesil.csv`. İşlem bilgisayarda yapılır, görüntü internete gönderilmez.

- `bolgeler.json`: bölge listesi. Şimdilik 81 il. Bir bölgeye birden çok ad yazılabilir: `"Bölge 7": ["Adana", "Ceyhan"]`
- `python -m pytest`: eşleştirme testleri
- `python olcum.py etiketler.jpg 8`: yapay bant videosuyla ölçüm (fotoğrafta 20 örnek etiket ister)

## Sınırlar
- Beyaz, dört köşeli etiket ve daha koyu paket bekler. Beyaz pakette etiketi bulamaz.
- Şehir adı kendi satırında, "ilçe / il" biçiminde veya TR-KOD içinde olmalı.
- Hareket bulanıklığı etiket genişliğinin %1-2'sini geçince okuyamaz: iyi ışık ve kısa pozlama gerekir.
- Kamera sabit durmalı.
- Önü kapanan kargoyu 1,5 saniye boyunca bandın hızına göre tahmin eder.
