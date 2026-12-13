# Demo Videosu — Konuşma Metni (v5, seslendirme sürelerine göre)

Video: `video/BioSignal-ABX-demo.mp4` — **117,5 sn, 30 fps, 1080p, sessiz**
Seslendirme kaynağı: `Kayt_44_eng.txt` (konuşma 0:02,46'da başlar, 1:56,46'da biter).
Kayıt yöntemi: uygulama bölümü sürekli ekran kaydıdır — yavaş kayan büyük kırmızı halka imleç (tıklamada halka efektiyle), yumuşak sayfa kaydırma, popup/toast geçişleri ve slaytlar arası fade'ler var; **zoom yok, sallanma yok, hızlandırma yok**. Uzun beklemelerdeki durağan kısımlar kesilerek süreler seslendirmeye oturtuldu.
Üretim script'leri: `scripts/record_demo.py` (kayıt) + `scripts/assemble_demo.py` (kesim/birleştirme). Önce `npm run preview -- --port 4173` çalıştırılır.
Altyazı: `video/BioSignal-ABX-demo.srt` (= `demo-subtitles.srt`), seslendirme zaman kodlarıyla birebir.

⚠️ Kanıt sayıları Ankara (Tatlar) + canlı yağmurla çekildi: popup'ta **0.19 → 0.59, aralık 6–12 gün** görünür (seslendirme 0.58 diyor; fark yuvarlamadan).
⚠️ Bu sürüm commit/push/upload EDİLMEDİ; onayından sonra yayınlanacak.

| Zaman | Görüntü | Oku (İngilizce) |
|---|---|---|
| 0:00–0:08 | Başlık slaytı | "Hello. Today, I'm going to talk to you about a very important problem." |
| 0:08–0:25 | Problem slaytı | "Antibiotic resistance left the headlines, yet it remains in our water — a hidden threat that the WHO calls an early warning signal and upcoming EU laws will soon require cities to monitor." |
| 0:25–0:44 | Üç silo + kör noktalar slaytları | "Today, this critical data sits in three separate silos: drug consumption, wastewater traces, and late lab gene findings, while unmonitored outlets like storm overflows, industrial links, and coastal tourism create blind spots on existing maps." |
| 0:44–0:49 | Uygulama ana ekranı (Ankara; üstte tek satırlık özet şeridi, kararda skor + kanıt yorumu) | "BioSignal-ABX unites these three signals on one screen." |
| 0:50–1:01 | Kör nokta katmanı açık + KN-02 popup'ı | "Clicking any real treatment plant pin reveals its risk score, chart, and plain-language verdict, while diamond markers expose local blind spots." |
| 1:03–1:20 | Gecikme kutuları + hizalama kanıtı popup'ı (0.19 → 0.59, 6–12 gün, üçlü pencere) | "Because signals take time to travel through a city, same-day correlation is just 0.19, jumping to 0.58 when shifted by a 6-to-12-day lag — an uncertainty window we keep visible on screen." |
| 1:20–1:30 | Zaman kaydırıcısı geçmiş günler, ani pik ve yağmur senaryoları | "Scrolling through time dynamically updates every metric, accounting for rain diluting traces or unexplained spikes when drug intake stays flat." |
| 1:30–1:40 | Grip sezonu senaryosu (Diyarbakır: yalnız alım 94/100), serbest mod kaydırıcıları, olaya atlama, jüri turu kartı | "You can also test scenarios with live sliders, jump to past events, or take the built-in jury tour." |
| 1:40–1:48 | Yöntem slaytı | "By pairing real plant locations, weather, and WHO data with clearly labelled catchment simulations," |
| 1:48–1:56 | Kapanış | "BioSignal-ABX replaces black-box scores with transparent rules for a problem that never truly went away." |

## Türkçe karşılık (aynı zaman kodlarıyla)
- 0:02 "Merhaba. Bugün size çok önemli bir sorundan bahsedeceğim."
- 0:08 "Antibiyotik direnci manşetlerden düştü; ama hâlâ suyumuzda. WHO'nun erken uyarı sinyali dediği gizli bir tehdit ve yakında AB yasaları şehirleri izlemeye zorunlu kılacak."
- 0:25 "Bugün kritik veri üç ayrı siloda duruyor: ilaç tüketimi, atık su izleri ve gecikmeli laboratuvar gen bulguları. Üstelik yağmur taşmaları, sanayi bağlantıları ve kıyı turizmi gibi izlenmeyen çıkışlar mevcut haritalarda kör noktalar yaratıyor."
- 0:44 "BioSignal-ABX bu üç sinyali tek ekranda birleştiriyor."
- 0:50 "Gerçek bir tesis noktasına tıklayınca risk skoru, grafiği ve sade dilli kararı görünüyor; elmas işaretler yerel kör noktaları gösteriyor."
- 1:03 "Sinyaller bir şehirde yol alırken zaman geçtiği için aynı gün korelasyonu sadece 0.19; 6–12 günlük gecikmeyle kaydırınca 0.58'e çıkıyor. Bu belirsizlik penceresini ekranda görünür tutuyoruz."
- 1:20 "Zaman içinde kaydırdıkça her metriği dinamik olarak güncelliyoruz; yağmurun izleri seyreltmesini ya da alım sabitken oluşan açıklanamayan pikleri hesaba katıyoruz."
- 1:30 "Senaryoları canlı kaydırıcılarla deneyebilir, geçmiş olaylara atlayabilir ya da yerleşik jüri turuna katılabilirsiniz."
- 1:40 "Gerçek tesis konumlarını, havayı ve WHO verisini açıkça etiketlenmiş havza simülasyonlarıyla eşleştirerek,"
- 1:48 "BioSignal-ABX, kara kutu skorları şeffaf kurallarla değiştiriyor — gerçekten hiç gitmeyen bir sorun için."
