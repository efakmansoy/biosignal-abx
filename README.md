# BioSignal-ABX (v3 iskelet)

Antibiyotik alımı (tedarik), atık sudaki ilaç izi ve direnç genini (lab) aynı tesiste
yan yana koyan **açık analiz iskeleti**. Önceki tek-dosya prototipindeki üç sorunu
gidermek için tasarlandı: sonsuz kaydırma, açıklamasız teknik terim/“AI slop” arayüz
ve doğrulanmamış “sabit gecikme + kritik uyarı” iddiası.

## Çalıştırma

```bash
npm install
npm run dev        # geliştirme sunucusu
npm run build      # dist/ altına statik build
npm run preview    # build'i yerelde sunar
```

## Mimari (serverless)

Sunucu bileşeni yok. Uygulama Vite + React ile statik tek sayfaya derlenir;
`dist/` klasörü herhangi bir statik barındırmaya (Cloudflare Pages, Vercel,
Netlify, nginx) konulabilir. Canlı veri katmanları tarayıcıdan açık API'lere gider:

| Katman | Kaynak | Durum |
|---|---|---|
| Tesis konumları | OpenStreetMap (ODbL), Overpass sorgusu + gömülü 13.12.2026 listesi | GERÇEK |
| Yağış (son 90 gün) | Open-Meteo API | CANLI (çekilemezse simülasyon + etiket) |
| Ülke antibiyotik tüketimi | WHO GLASS 2025, Our World in Data üzerinden (CC BY) | CANLI (Türkiye veri setinde yok → panelde açıkça yazar) |
| Tedarik / atık su izi / direnç geni serileri | Tohumlu simülasyon (`src/lib/sim.js`) | SİMÜLASYON (her ekranda etiketli) |

## Yöntem notları (dürüstlük)

- **Sabit gecikme yok.** Eski prototip “tedarik +4 gün, lab −2 gün” sabitlerini
  kullanıyordu; literatür gecikmenin değişken olduğunu gösteriyor. Bu iskelet
  0–21 günü günlük *değişimler* üzerinden tarar ve en iyi uyumun aralığını +
  korelasyonu gösterir. Simülasyonda her tesise 3–18 gün arası farklı gerçek
  gecikme ve aktarım gücü atanır.
- **“Kritik biyogüvenlik uyarısı” dili yok.** Karar kartı şeffaf bir kural
  tabanıdır: her katman kendi geçmişinin %80'lik eşiğini aştıysa işaretlenir;
  çıktı “örnekleme önceliği”dir. Her kartta “bu sonuç neyi kanıtlamaz?” kutusu vardır.
- **Tek ekran.** Masaüstünde sayfa kaymaz: harita + tesis özeti solda, grafik ve
  gecikme panelleri ortada, karar kartı + ülke bağlamı sağda. Mobilde tek kolona döner.

## Özellikler

- **TR/EN dil geçişi** (üst bar; `?lang=en` parametresi de çalışır, seçim saklanır).
- **Jüri turu:** 9 adımlık otomatik anlatımlı tur; senaryo/gün/pop-up/harita katmanlarını sırayla açar.
- **Zaman kaydırıcısı:** harita, kartlar ve grafik seçilen güne göre yeniden hesaplanır.
- **Nokta skorları:** haritadaki her tesiste 0–100 bileşik skor rozeti (renk = seviye).
- **Serbest mod:** bugünün değerlerini kaydırıcılarla kurcalama; yağmur+arıtma hesabıyla canlı bileşik skor.
- **Olay paneli:** sağ kolonda her zaman görünür geçmiş olaylar (erken kazanç hesabıyla).
- **Senaryo okuması:** her senaryoda "bu grafikte neye bakmalı?" sade açıklama kutusu.
- **Kör nokta katmanı:** sensörsüz çıkışlar (simülasyon) haritada elmas işaretlerle.
- **Hizalama kanıtı pop-up'ı:** ham vs hizalı uyum + gecikme aralığı (belirsizlik korunur).
- Pop-up'lar: grafik açıklaması, olay listesi (erken kazanç), tek-katman testi, kanıt kartı detayı, ülke tüketimi.
- **JSON dışa aktarım**, localStorage kalıcılığı, sıfırlama.
- Ayrı sayfalar: “Bu proje nedir?” ve “Veri kaynakları ve sınırlar” sekmeleri.

## Sonraki adımlar (gerçek veriye genişleme)

1. Nehir farmasötik arka planı: Wilkinson vd. 2022 (PNAS) / PHARMS-UBA konsantrasyonları.
2. ARG profilleri: SRA/ENA metagenomları + CARD RGI; Türkiye resistomu için Kurt vd. 2026.
3. Tüketim: ECDC ESAC-Net; Türkiye için TİTCK/SGK toplulaştırılmış ATC sınıfı verisi (KVKK uyumlu, havza düzeyi).
4. Debi/nüfus normalizasyonu: TÜİK Su ve Atıksu İstatistikleri.
