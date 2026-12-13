# BioSignal-ABX

Antibiyotik alımı (tedarik), atık sudaki ilaç izi ve direnç genini (lab) aynı tesiste
yan yana koyan **açık analiz uygulaması**. Önceki tek-dosya prototipindeki üç sorunu
gidermek için tasarlandı: sonsuz kaydırma, açıklamasız teknik terim/“AI slop” arayüz
ve doğrulanmamış “sabit gecikme + kritik uyarı” iddiası.

> Uygulamadaki her şeyin ayrıntılı dökümü: [`UYGULAMA-OZELLIKLERI.md`](UYGULAMA-OZELLIKLERI.md)

## Çalıştırma

```bash
npm install
npm run dev        # geliştirme sunucusu
npm run build      # dist/ altına statik build
npm run preview    # build'i yerelde sunar
npm run lint       # oxlint
```

## Mimari (serverless)

Sunucu bileşeni yok. Uygulama Vite + React ile statik tek sayfaya derlenir;
`dist/` klasörü herhangi bir statik barındırmaya (Cloudflare Pages, Vercel,
Netlify, nginx) konulabilir. Canlı veri katmanları tarayıcıdan açık API'lere gider:

| Katman | Kaynak | Durum |
|---|---|---|
| Tesis konumları | OpenStreetMap (ODbL), Overpass sorgusu + gömülü 13.12.2026 listesi (26 tesis) | GERÇEK |
| Yağış (son 90 gün) | Open-Meteo API | CANLI (çekilemezse simülasyon + etiket) |
| Ülke antibiyotik tüketimi | WHO GLASS 2025, Our World in Data üzerinden (CC BY) | CANLI (Türkiye veri setinde yok → panelde açıkça yazar) |
| Tedarik / atık su izi / direnç geni serileri | Tohumlu simülasyon (`src/lib/sim.js`) | SİMÜLASYON (her ekranda etiketli) |

## Yöntem notları (dürüstlük)

- **Sabit gecikme yok.** Eski prototip “tedarik +4 gün, lab −2 gün” sabitlerini
  kullanıyordu; literatür gecikmenin değişken olduğunu gösteriyor. Uygulama
  0–21 günü günlük *değişimler* üzerinden tarar ve en iyi uyumun aralığını +
  korelasyonu gösterir. Simülasyonda her tesise 3–18 gün arası farklı gerçek
  gecikme ve aktarım gücü atanır.
- **“Kritik biyogüvenlik uyarısı” dili yok.** Karar kartı şeffaf bir kural
  tabanıdır: her katman kendi geçmişinin %80'lik eşiğini aştıysa işaretlenir;
  çıktı “örnekleme önceliğidir”. Skor, aktif katmanların yüzdelik sıralarının
  ortalamasıdır (mutlak risk değildir). Her kartta “bu sonuç neyi kanıtlamaz?”
  kutusu ve dinamik bir kanıt yorumu vardır.
- **Tek ekran.** Masaüstünde sayfa kaymaz: harita + tesis özeti solda, grafik ve
  gecikme panelleri ortada, karar kartı + olaylar sağda. Mobilde tek kolona döner.
- Katman düğmeleri yalnız grafiği değil **kararı, skoru ve harita pinlerini** de
  etkiler; katman kapatılırsa sonuç kalan katmanlarla verilir ve notu düşülür.

## Senaryolar ve antibiyotik sınıfları

Altı senaryo: **Olağan**, **Tedarik artıyor**, **Grip sezonu** (yalancı pozitif
testi — tedarik yükselir, iz/gen yatay kalır), **Yağmur yağıyor** (seyrelme),
**Ani pik** (alım sabitken iz yükselir), **Gen artışı** (iz düşükken gen yükselir).

Antibiyotik sınıfı seçimi (Florokinolonlar, Beta-Laktamlar, Makrolidler,
Sülfonamidler) simülasyon desenini değiştirir: her sınıfın tedarik genliği,
atık suya aktarımı ve lab direnç tepkisi/gecikmesi farklı parametrelenir
(`ABX_PARAMS`, `src/lib/sim.js`). Bu kalibre edilmiş gerçek veri değil,
etiketli senaryo simülasyonudur.

## Özellikler

- **TR/EN dil geçişi** (üst bar; `?lang=en` de çalışır, seçim saklanır).
- **Özet şeridi:** tesis sayısı, öncelikli/izleme tesis sayıları, seçili skor,
  aktif katman durumu, k-Anonim tasarım hapı, görülen gün ve en yüksek skorlu
  3 tesise hızlı geçiş çipleri.
- **Harita:** 26 gerçek tesis (canlı OSM ile yenilenebilir), kademe renkli skor
  pinleri, tıklanınca tesis detayları; **kör nokta katmanı** (KN kodlu, risk ve
  mevcut kanıt metinleriyle, simülasyon).
- **90 günlük grafik:** indeksli üç seri + yağış şeridi, hover'da indeks + ham
  değerler, görülen gün imleci, grafik açıklama pop-up'ı ve senaryoya özgü
  "neye bakmalı?" okuma kutusu.
- **Karar kartı:** şeffaf p80 kuralı, 0–100 sıra skoru, katman kontrolleri
  (sıra değerleriyle), dinamik kanıt yorumu, "ne kanıtlamaz?" kutusu.
- **Gecikme kanıtı:** iki lag paneli (aralık korunarak) + detay pop-up'ı
  (ham/hizalı uyum, iki ve üç çizginin birlikte yüksek olduğu pencereler,
  tepe-günü saçılımı).
- **Zaman kaydırıcısı:** harita, kartlar ve grafik seçilen güne göre yeniden
  hesaplanır; **Günleri oynat** ve **Bugüne dön** ile.
- **Jüri turu:** 9 adımlık otomatik anlatımlı tur; senaryo/gün/pop-up/harita
  katmanlarını sırayla açar.
- **Serbest mod:** bugünün değerlerini kaydırıcılarla kurcalama (iz, alım
  değişimi, lab, yağmur, arıtma giderimi); tesis bazında oturumda saklanır,
  canlı bileşik skor verir.
- **Olay paneli:** sağ kolonda her zaman görünür geçmiş olaylar (erken kazanç
  hesabıyla); tıklayınca ekran o güne gider.
- **Pop-up'lar:** grafik açıklaması, gecikme açıklaması, hizalama kanıtı,
  olay listesi, sayısal tek-katman (LOO) testi, kanıt kartı detayı, gerçek
  ülke tüketimi verisi.
- **JSON dışa aktarım** (tesis, senaryo/sınıf, katmanlar, lag sonuçları,
  kanıt pencereleri, olaylar…), localStorage kalıcılığı, derin linkler
  (`?lang=&scenario=&day=&site=&blind=&view=&manual=&abx=`), sıfırlama ve toast
  bildirimleri.
- Ayrı sayfalar: “Bu proje nedir?” ve “Veri kaynakları ve sınırlar” sekmeleri.

## Demo videosu üretimi

Seslendirme dosyası `Kayt_44_eng.txt` sürelerine göre hazırlanmış 117,5 sn'lik
video `video/BioSignal-ABX-demo.mp4` yolundadır (altyazı: `demo-subtitles.srt`).
Üretim script'leri: `scripts/record_demo.py` (kayıt; `npm run preview -- --port 4173`
önce) ve `scripts/assemble_demo.py` (kesim/birleştirme). Zamana çizelgesi ve
konuşma metni: `VIDEO-SCRIPT.md`.

## Sonraki adımlar (gerçek veriye genişleme)

1. Nehir farmasötik arka planı: Wilkinson vd. 2022 (PNAS) / PHARMS-UBA konsantrasyonları.
2. ARG profilleri: SRA/ENA metagenomları + CARD RGI; Türkiye resistomu için Kurt vd. 2026.
3. Tüketim: ECDC ESAC-Net; Türkiye için TİTCK/SGK toplulaştırılmış ATC sınıfı verisi (KVKK uyumlu, havza düzeyi).
4. Debi/nüfus normalizasyonu: TÜİK Su ve Atıksu İstatistikleri.
