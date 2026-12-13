# Teslim Paketi — Blind Spot Hackathon (BioSignal-ABX)

Formu yalnızca takım kaptanı doldurur. Aşağıdaki alanları kopyala-yapıştır yap;
köşeli parantezleri kendin doldur.

## Takım (form alanı)
- Kaptan adı + e-posta: [EKLENECEK]
- Takım üyesi 2 adı + e-posta: [EKLENECEK / tek kişilikse boş]
- Takım üyesi 3-4: [EKLENECEK / boş]

## Linkler
- GitHub deposu (public): https://github.com/efakmansoy/biosignal-abx
- Canlı uygulama (GitHub Pages): https://efakmansoy.github.io/biosignal-abx/
- Demo videosu (1:58, sessiz — seslendirmeyi sen eklersin): https://github.com/efakmansoy/biosignal-abx/releases/tag/demo-video (mp4: `BioSignal-ABX-demo.mp4`)
  Not: Dosyayı yükleyip "herkese açık izleme linki" almak istersen YouTube'a "listelenmemiş" olarak da yükleyebilirsin; release linki de doğrudan oynatılabilir/dindirilebilir bir mp4'tür.

## Anahtar cümle bağlantısı (en fazla 2 cümle) — kopyala
Antibiotic resistance left the headlines but never left the wastewater: the EU will soon require large cities to monitor it there, yet intake, wastewater traces and resistance genes still live in three systems that never meet. BioSignal-ABX is the missing shared screen for that blind spot — it aggregates the three biosecurity signals on one map, with the uncertainty shown instead of hidden.

## Açıklama (≤2000 karakter) — kopyala
Antibiotic resistance is rising after the headlines moved on, and the EU will soon require large cities to monitor it in wastewater. Yet the three signals that could warn us early — drug intake, wastewater traces, and resistance genes — live in health, environment, and hospital-lab systems that never meet. BioSignal-ABX puts 26 real Turkish treatment plants (OpenStreetMap) on one screen with live rainfall (Open-Meteo) and WHO country consumption data, and shows intake, trace, and gene series side by side. Because Türkiye publishes no open catchment-level intake data, those three series are clearly labelled simulations, generated deterministically with per-plant variable delays (3–18 days), rain dilution, unexplained spikes, and post-treatment gene enrichment. Instead of a fixed lag and a black-box score, the tool scans 0–21 day delays on daily changes, reports the match as an uncertain range, and outputs a transparent re-sampling priority with a “what this does not prove” box. Blind-spot outlets with no sensor (storm overflows, old industrial links, tourism discharges, shallow bays) are shown as their own layer, map pins carry per-plant 0–100 scores, a free-play mode lets anyone move today's sliders and watch the composite score recompute, and an always-visible events panel lists past triggers. If intake data were opened at catchment level, the same screen would run on real data.

## AI kullanımı beyanı (kural: hangi araçlar, nasıl)
Built with an AI coding agent (Muse Ember via OpenCode) used for: writing and refactoring the React codebase, TR/EN interface copy, implementing the deterministic simulation, lag-scan and event logic, and running build/screenshot verification. Data claims were checked against live APIs on 13 Dec 2026 (Open-Meteo; WHO GLASS via Our World in Data). Simulated data layers are labelled in the app itself. No personal data was scraped or used. An earlier single-file prototype existed before the tracked phrase; it is not part of this repository and no old code is scored — this codebase was written fresh after the phrase dropped.

## Starchart AI geri bildirimi ($100 ödülü — AYRI bölüm)
Bu bölüm ödül için ayrı değerlendiriliyor; göndermeden önce 5 dakika `trystarchart.com`'da dene (hesap aç, deck'teki akışı: fotoğraf/soru, değeri sürükle, noktaya tıkla-sor), sonra `STARCHART-FEEDBACK.md` taslağındaki soruları kendin cevapla. Formda: kayıt olduğun e-postalar + geri bildirimin. Kısa ve net olan kazanır.

## Kontrol listesi (son 10 dakika)
- [ ] Takım adları/e-postaları dolduruldu (kaptan + üyeler; üye isen herkes Starchart hesabı açtı)
- [ ] Canlı link açılıyor mu? (Pages ilk yayında 1-2 dk sürebilir)
- [ ] Video linki gizli değil / release mp4 iniyor mu?
- [ ] Açıklama 2000 karakterin altında (bu metin ~1450)
- [ ] 13 Dec 13:00 ET = 21:00 Türkiye (TSİ) son teslim — uzatma yok
