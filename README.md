# Yeşil Kargo (telefon sürümü)

Telefon kamerasıyla kargo etiketlerini okur, seçilen bölgenin kargolarını yeşil gösterir. Tarayıcıda çalışır, görüntü internete gönderilmez.

Bölge listesi `bolgeler.json` dosyasındadır: 81 il ve İstanbul ilçeleri. Uygulamada mahalle gibi başka yazılar da eklenebilir. Bu depo herkese açıksa içine etiket fotoğrafı, müşteri veya kargo verisi koymayın.

Kullanılan parçalar: PP-OCRv3 modelleri (PaddleOCR / RapidOCR, Apache-2.0), onnxruntime-web 1.31.1 (MIT).

Video üzerinde çalışan bilgisayar sürümü `program/` klasöründedir.
