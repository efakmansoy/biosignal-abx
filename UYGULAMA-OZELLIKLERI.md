# BioSignal-ABX — Uygulamada Olan Her Şey (güncel envanter)

Bu dosya, kodun **şu anki** durumunun tam özellik dökümüdür (commit `6ceaa96` sonrası).
`README.md` mimari/yöntem açısından hâlâ doğru ama aşağıdaki yeni özelliklerin çoğu orada yok
(fark listesi sonda). Kaynak referansları: `src/App.jsx`, `src/components/`, `src/lib/`, `src/data/sites.js`.

## 1. Genel çerçeve

- Tek sayfa React uygulaması (Vite + React 19 + Leaflet), sunucusuz/statik; `dist/` herhangi bir statik hostingde çalışır.
- Üç görünüm (üst sekmeler): **Analiz ekranı**, **Bu proje nedir?**, **Veri kaynakları ve sınırlar**.
- **TR/EN** dil geçişi (üst bar düğmeleri + `?lang=en` parametresi; seçim `biosignal-lang` ile saklanır, `<html lang>` da güncellenir).
- Masaüstünde 3 kolon (harita | grafik/gecikme | karar+olaylar), sayfa kaymaz; mobilde tek kolon.
- Ekranlardaki tüm metinler i18n sözlüklerinden gelir: `src/lib/i18n.js` (ana), `src/lib/strings2.js` (tur/olay/kör nokta/kanıt), `src/lib/strings3.js` (serbest mod, okuma kutusu, şerit/kanıt/sınıf metinleri).

## 2. Üst bar + özet şeridi

- Marka ("BioSignal-ABX"), görünüm sekmeleri, **Jüri turu** düğmesi, TR/EN geçişi, "Üç çizgi: simülasyon" rozeti.
- Analiz ekranının altında **tek satırlık özet şeridi** (kart değil): tesis sayısı · öncelikli (tier≥2) + izleme (tier=1) sayıları · seçili tesis skoru/kademesi · aktif katman "3/3" + güven metni (Tam Kesişim / Kısmi / Tekil Katman) · "k-Anonim (tasarım hedefi)" hapı · görüntülenen gün (Bugün • canlı / geçmiş gün tarihi) · en yüksek skorlu **3 tesis çipi** (tıklayınca haritada seçilir). Değerler katman görünürlüğü ve kaydırıcı gününe göre hesaplanır.

## 3. Harita (`src/components/MapView.jsx`)

- Leaflet + OpenStreetMap karoları, zoom/pan; **26 gömülü gerçek AAT** (`src/data/sites.js`, OSM'den 13.12.2026 seçkisi) + "Listeyi yenile" ile canlı Overpass sorgusu (max 160 tesis, `fetchOsmSites`).
- Her tesiste **skor pini** (o günün senaryo+katmanlara göre skoru); renk = kademe: Normal / Tek sinyal / Daha sık bak / Önce örnek al. Seçili pin büyür; seçim görünür alan dışındaysa harita kayar.
- Pin popup'ı: tesis adı, şehir, "Simülasyonda öncelik" etiketiyle kademe.
- Lejant: 4 kademe + (kör noktalar açıksa) kör nokta işareti; liste kaynağı etiketi ("gömülü OSM listesi · 13.12.2026" / "canlı OSM sorgusu") + yenileme sonuç mesajı.
- **Kör nokta katmanı** (12 işaret, sabit tanımlar gerçek tesislere çapalı): tipler CSO / sanayi / turizm / koy; kodlar KN-01… sırayla. Popup'ta kod + tip + tipe özgü **risk ve mevcut kanıt** metni + "sensör yok" gövdesi + SİMÜLASYON etiketi. Açılışta toast çıkar.

## 4. Tesis kartı

- Ad, `şehir · işletmeci · sınıf` (evsel / yaz nüfusu / evsel+sanayi / endüstriyel), OpenStreetMap kayıt linki.
- Son 7 gün yağışı (mm), yağış veri kaynağı etiketi (gerçek Open-Meteo / simülasyon), son 30 gün yağış şeridi + seyrelme açıklaması.

## 5. Veri katmanları

| Katman | Kaynak | Durum |
|---|---|---|
| Tesis konumları | OpenStreetMap / Overpass + gömülü liste | GERÇEK |
| Yağış (son 90 gün) | Open-Meteo (`fetchRain90`); çekilemezse tohumlu simülasyon | CANLI (fallback etiketli) |
| Ülke antibiyotik tüketimi | WHO GLASS / Our World in Data (`fetchConsumptionPeers`); yoksa 2023 önbelleği (`PEERS_FALLBACK`) | CANLI (Türkiye veri setinde yok → panelde yazar) |
| Tedarik / atık su izi / direnç geni | `src/lib/sim.js` tohumlu simülasyon | SİMÜLASYON (her ekranda etiketli) |

## 6. Simülasyon çekirdeği (`src/lib/sim.js`)

- **90 gün** (`DAYS`), tarihler bugünden geriye üretilir (`makeDates`).
- Tohum: `site.id * 97 + 12345 + sınıf tohumu`; deterministik (mulberry32).
- Tesis başına farklı: gerçek gecikme 3–18 gün, tedarik→deşarj aktarım gücü, lab gecikmesi 2–9 gün (+sınıf farkı), mevsim fazı.
- Tedarik: rastgele yürüyüş + mevsimsel sinüs (+ senaryo bump'ı). Atık su: gecikmeli tedarik × aktarım − yağış seyrelmesi (`/(1+rain/26)`). Lab: gecikmeli atık su + kendi yürüyüşü (+ arg senaryosunda arıtma sonrası zenginleşme bump'ı). Seriler 3'lü yumuşatma ile üretilir.
- Yağış: canlı Open-Meteo dizisi varsa o, yoksa tohumlu simülasyon; `rain` senaryosunda 55–82. günler arası ×3.
- Grafik için her seri kendi içinde 0–100 indekse çevrilir (`toIndex`).

## 7. Senaryolar (6)

| ID | Etiket | Desen |
|---|---|---|
| `base` | Olağan | Büyük desen yok (zemin yürüyüşleri) |
| `supply` | Tedarik artıyor | 70. gün merkezli tedarik bump'ı (genlik sınıfa göre); iz gecikmeyle izler |
| `flu` | Grip sezonu (yalancı pozitif testi) | Tedarik bump'ı var ama atık su **bump'sız** tedarikten beslenir; tek çizgi yükselir, bileşik karar yükselmez |
| `rain` | Yağmur yağıyor | 55–82. günler arası yağış ×3 → iz seyrelir |
| `spike` | Ani pik | Atık suda ani bump (81. gün), alım yatay → açıklanamayan pik |
| `arg` | Gen artışı | Lab'de bump (77. gün), iz düşükken gen yükselir |

Her senaryoda: açıklama metni, "bu tek başına neyi kanıtlamaz?" notu, "bu grafikte neye bakmalı?" okuma kutusu (3 madde, `strings3.js`).

## 8. Antibiyotik sınıfları (`ABX_PARAMS`)

Senaryo panelindeki select: Florokinolonlar (Siprofloksasin) · Beta-Laktamlar (Meropenem/Amoksisilin) · Makrolidler (Azitromisin) · Sülfonamidler (Sülfametoksazol).
Sınıf; tohumu, tedarik bump genliğini, aktarımı, lab kazancını/gecikmesini ve arg bump'ını değiştirir (aynı tesiste farklı skor/kademe/gecikme üretir):

| Sınıf | supplyAmp | attenMul | labGain | labLagAdd | argAmp | Gen işaretleri (etikette) |
|---|---|---|---|---|---|---|
| fluoro | 58 | 1.00 | 1.00 | 0 | 42 | qnr / gyrA ilişkili |
| beta | 74 | 0.82 | 1.30 | +2 | 55 | blaCTX-M / blaNDM |
| macro | 44 | 0.68 | 0.75 | +1 | 30 | ermB |
| sulfa | 52 | 1.18 | 1.12 | 0 | 48 | sul1 / sul2 |

Not (arayüzde de yazar): sınıf simülasyon desenini değiştirir; kalibre edilmiş gerçek veri değildir.

## 9. Ana grafik (`src/components/MainChart.jsx`)

- Son 90 gün, 3 indeksli seri (alım turuncu, atık su izi yeşil, direnç geni mor) + alt kenarda yağış şeridi; tarih ekseni (15 günde bir) ve "bugün".
- **Hover tooltip:** günün indeks değerleri + **ham değerler** + yağış (mm, canlı/simülasyon etiketiyle).
- Görülen gün imleci (kesikli teal çizgi, dilimlenmiş serinin ucunda).
- Katman aç/kapat düğmeleri: grafiği **ve** kararı etkiler (bkz. §10). "Bu grafik ne anlatıyor?" popup'ı (seri açıklamaları, ölçek notu, hover ipucu, sebep-sonuç uyarısı).
- Lejant + "her çizgi kendi içinde 0–100" ölçek notu.

## 10. Karar kartı (verdict) ve skor

- Kural: her katmanın **son 7 gün ortalaması**, kendi geçmişinin **p80**'ini aşarsa işaretlenir. Çıktı: `{aktif yüksek}/{aktif katman}` + kademe (Normal görünüyor / Tek sinyal var / Daha sık bakın / Önce bunu örnekleyin).
- **Skor (0–100):** aktif katmanların yüzdelik sıralarının ortalaması; kartta büyük sayı + "mutlak risk değildir, kendi geçmişine göre konum" notuyla. Liste satırlarında da sıra değeri yazar.
- Katman kapatılırsa skor/karar/harita pinleri yeniden hesaplanır; <3 katmanda "Eksik katman" notu çıkar.
- Yağış uyarısı (son 7 gün yağışı >12 mm ise), şeffaf kural notu ("gizli puan yok, çizgiler simülasyon").
- **Kanıt yorumu** (dinamik, 6 dal): eksik katman uyarısı / açıklanamayan pik (iz yüksek, alım yatay) / yağış maskesi / doğrulanmış örtüşme / kısmi sinyal / temel seyir — sınıf adıyla üretilir.
- "Bu tek başına neyi kanıtlamaz?" kutusu (senaryoya özgü).
- Aksiyonlar: Geçmiş olaylar · Tek başına baksaydık? · Kanıt kartı detayı · Ülke tüketimi popupları; JSON indir; Sıfırla.

## 11. Gecikme analizi

- İki **LagBox** (Alım→İz, İz→Gen): 0–21 gün taraması **günlük değişimler** üzerinden (Pearson); çubuklar r değerleri, en iyi + ona yakın gecikmeler vurgulu; düz dilde yorum (birlikte hareket etmiyor / biraz / ediyor) + aralık.
- **Hizalama kanıtı popup'ı:** aynı gün r → en iyi gecikmede r, en iyi gecikme gün, benzer uyum aralığı, iki çizginin birlikte yüksek olduğu günler, **üç çizginin birlikte yüksek olduğu günler**, tepe günleri sıralaması + **saçılımı (gün)**. Lag paneli altında üçlü pencere satırı da görünür.
- Sabit +4/−2 gün kullanılmaz; gecikme veriden tahmin edilir, aralık gizlenmez.

## 12. Zaman kaydırıcısı

- 29–89. gün aralığı (90 günün son ~61 günü); sürükleyince harita, karar, grafik ve gecikme o güne göre yeniden hesaplanır (seriler dilimlenir, indeks/analiz dilim üzerinden).
- **Günleri oynat** (650 ms/gün), **Bugüne dön**, geçmiş gün rozeti + uzun tarih. Olay paneli tam geçmişten beslenir (kaydırıcıdan bağımsız).

## 13. Olaylar (`rollingEvents`)

- 20. günden itibaren katman hâllerindeki geçişler: TRIPLE (3 katman), OVERLAP (2 katman), CONC (iz), PROC (alım), LAB (gen), DIL (yağış sonrası iz düşüşü; 10 gün cooldown).
- **Erken kazanç:** bileşik işaretin, tek çizginin p90 eşiğini aştığı günden kaç gün önce belirdiği.
- Sağda her zaman görünür panel (ilk 6 olay + kazanç satırı), popup'ta tamamı (max 16); tıklayınca ekran o güne gider.

## 14. Popup'lar

| Popup | İçerik |
|---|---|
| Grafik açıklaması | Seri tanımları, ölçek/hover notları, sebep-sonuç uyarısı |
| Gecikme açıklaması | Çubukların anlamı, aralık kavramı, günlük-değişim yöntemi |
| Hizalama kanıtı | §11'deki sayılar |
| Geçmiş olaylar | Tam olay listesi + erken kazanç |
| Tek katman körlüğü (LOO) | Her katmanın tek başına **sıra değeri** + yüksek/normal yorumu + birleşik sonuç |
| Kanıt kartı detayı | Neden ihmal edildi (3 madde), bu tesisin karıştırıcıları (yağış, yaz nüfusu, senaryo notu), ölçüm kapsamı tablosu |
| Ülke tüketimi | 8 ülke barları (canlı WHO/OWID ya da 2023 önbellek etiketiyle), Türkiye yoksa boşluk açıklaması, kaynak |

## 15. Serbest (manuel) mod

- "Serbest oyna" düğmesiyle açılır; bugünün değerleriyle oynama: iz (0–180), alım değişimi (−%50…+%100), lab (0–140), yağmur (0–60 mm), arıtma giderimi (%0–95).
- Hesap: önce yağmur seyreltir, sonra arıtma azaltır; skor = aktif katmanların geçmiş içindeki **sıralarının ortalaması**; kalan iz ve bileşenler gösterilir, skor barı güncellenir, seçili tesisin harita pini de bu skoru alır.
- Değerler **tesis bazında oturum boyunca** saklanır (localStorage'a yazılmaz); sıfırlamada temizlenir.

## 16. Sayfalar

- **Bu proje nedir?** — giriş, neden önemli (AB kuralı ~2030), ne yapar/yapmaz, neden simülasyon, dürüstlük ilkeleri.
- **Veri kaynakları ve sınırlar** — kaynak tablosu (GERÇEK/CANLI/SİMÜLASYON etiketli), bilimsel sınırlar (değişken gecikme, İsviçre çalışması, gen≠hastalık, arıtma zenginleşmesi, toplam kullanım uyumsuzluğu, AB direktifi), gerçek veriye genişleme yol haritası, mimari notu.

## 17. Jüri turu

- 9 adım, otomatik (9 sn/adım; oynat/duraklat, geri/ileri/bitir), her adımda ilgili panel vurgulanır ve bir eylem çalışır: İzmir tesisi seçimi, kör noktalar, grafik açıklaması, hizalama kanıtı, geçmiş güne kaydırma, ani pik senaryosu, olaylar, ülke verisi. Ekran kilidi/perde yoktur.

## 18. Kalıcılık, derin link, dışa aktarma, sıfırlama, bildirimler

- `localStorage`: `biosignal-state` {selectedId, scenario, visible, showBlind, manualMode, abxClass}, `biosignal-lang`. Serbest mod değerleri ve kaydırıcı günü saklanmaz.
- Derin link: `?lang=&scenario=&day=&site=&blind=1&view=&manual=1&abx=` (gün 29'a kenetlenir).
- **JSON dışa aktarım:** zaman damgası, tesis (id/şehir/sınıf), senaryo+sınıf+gen, görülen gün, görünür katmanlar, kademe/skor, katman kontrolleri (değer+p80+sıra), kapsam, yağış kaynağı, iki lag sonucu, hizalama kanıtı (pencereler dahil), serbest mod hesabı, en iyi 3 tesis, öncelikli/izleme sayıları, ülke verisi durumu, olaylar + erken kazanç, "sentetik" notu.
- **Sıfırla:** Paşaköy (191095491) + `supply` senaryosu + tüm katmanlar açık + kör nokta kapalı + serbest mod kapalı (değerler temizlenir) + sınıf florokinolon + bugün + popup/tur kapalı.
- **Toast bildirimleri:** senaryo yüklendi, JSON indi, sıfırlandı, kör nokta açıldı, OSM yenileme sonucu.
- Harita/listede hata olursa uygulama çökmez; canlı servisler düşerse simülasyon/önbellek + etiketle devam eder.

## 19. Teknik / dosyalar

- `npm run dev|build|preview|lint` (oxlint). Bağımlılıklar: react, react-dom, leaflet, vite.
- `src/App.jsx` (ekran + durum), `src/components/MapView.jsx` (Leaflet), `src/components/MainChart.jsx` (SVG grafik), `src/data/sites.js` (26 tesis), `src/lib/sim.js` (simülasyon+analiz+olaylar), `src/lib/api.js` (Open-Meteo / OWID / Overpass), `src/lib/i18n.js`, `strings2.js`, `strings3.js`, `src/index.css`, `src/main.jsx`.
- Demo videosu üretim script'leri: `scripts/record_demo.py`, `scripts/assemble_demo.py` (önce `npm run preview -- --port 4173`).
- Canlı link (SUBMISSION.md): GitHub Pages.

## 20. Bilinçli sınırlar (yapılmayanlar)

- Mutlak eşikli (ng/L) skor formülü, sinerji bonusu, tek-katman istisnası, sabit +4/−2 gün hizalama grafiği **yok** (bilinçli: kalibre edilmemiş mutlak eşikler kullanılmıyor).
- "Kritik uyarı/salgın" dili yok; çıktı yeniden örnekleme önceliğidir.
- pH/çözünmüş O₂/sıcaklık gibi ölçüm değeri gösterilmez (kaynağı yok).

## README.md ile farklar (README neden eksik kalıyor)

README'nin mimari/yöntem bölümü doğru; eksik/güncel olmayanlar:

1. Senaryo listesinde **grip sezonu (`flu`)** yok.
2. **Antibiyotik sınıfı seçimi ve sınıf parametreleri** hiç yok.
3. **Özet şeridi** (tesis/öncelik sayıları, katman durumu, k-Anonim hapı, top-3 çipleri) yok.
4. Karar kartındaki **skor + sıra değerleri + eksik katman notu + dinamik kanıt yorumu** yok.
5. Katman kapatmanın **kararı da etkilediği** yazmıyor (README sadece grafik katmanı izlenimi veriyor).
6. LOO'nun **sayısal** olduğu, kanıt popup'ındaki **üçlü pencere + tepe saçılımı** yok.
7. Kör noktaların **KN kodları ve risk/kanıt detayları** yok.
8. Grafik tooltip'indeki **ham değerler** ve gün imleci yok.
9. Serbest modun **tesis bazında oturum kalıcılığı**, **toast** bildirimleri, zengin **JSON içeriği**, `?abx=` derin linki yok.
10. Başlık hâlâ "(v3 iskelet)" diyor; içerik v3 iskeletin ötesinde.
