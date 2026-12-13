// Simülasyon + analiz çekirdeği.
//
// DÜRÜSTLÜK KURALI: Buradaki üç zaman serisi de (tedarik / atık su izi / lab)
// bu ülkede havza düzeyinde açık veri olmadığı için SİMÜLASYONDUR ve arayüzde
// öyle etiketlenir. Simülasyon, literatürdeki bilinen desenleri öğretmek için
// kuruldu: değişken gecikme, yağışla seyrelme, arıtma sonrası gen
// zenginleşmesi, açıklanamayan (sanayi/kaçak) pik. Gerçek katmanlar ayrıca
// gelir: harita (OSM), yağış (Open-Meteo), ülke tüketimi (WHO GLASS).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DAYS = 90;

// Metinler i18n.js'de (TR/EN); burada sadece senaryo kimlikleri durur.
export const SCENARIOS = [{ id: "base" }, { id: "supply" }, { id: "flu" }, { id: "rain" }, { id: "spike" }, { id: "arg" }];

const bump = (d, c, w, amp) => amp * Math.exp(-((d - c) ** 2) / (2 * w * w));
const smooth = (arr, win = 3) =>
  arr.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -win; k <= win; k++) { const j = i + k; if (j >= 0 && j < arr.length) { s += arr[j]; n++; } }
    return s / n;
  });

export function makeDates() {
  const out = [];
  const today = new Date(); today.setHours(12, 0, 0, 0);
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    out.push(d);
  }
  return out;
}

// Antibiyotik sınıfı parametreleri (SİMÜLASYON — kalibre edilmiş farmakokinetik değil;
// her sınıfın tedarik hacmi, atık suya aktarımı ve direnç tepkisi deseni farklı modellenir).
export const ABX_PARAMS = {
  fluoro: { seed: 0,       supplyAmp: 58, attenMul: 1.00, labGain: 1.00, labLagAdd: 0, argAmp: 42 },
  beta:   { seed: 7919,    supplyAmp: 74, attenMul: 0.82, labGain: 1.30, labLagAdd: 2, argAmp: 55 },
  macro:  { seed: 104729,  supplyAmp: 44, attenMul: 0.68, labGain: 0.75, labLagAdd: 1, argAmp: 30 },
  sulfa:  { seed: 1299709, supplyAmp: 52, attenMul: 1.18, labGain: 1.12, labLagAdd: 0, argAmp: 48 },
};

// scenarioId, site, rainOverride (90 günlük GERÇEK yağış dizisi ya da null), abxClass
export function generateSeries(site, scenarioId, rainOverride, abxClass = "fluoro") {
  const P = ABX_PARAMS[abxClass] || ABX_PARAMS.fluoro;
  const rng = mulberry32(site.id * 97 + 12345 + P.seed);
  // Her tesisin "gerçek" gecikmesi farklı: sabit +4 gün YOK. (Nature Comms: değişken gecikme)
  const trueLag = 3 + Math.floor(rng() * 16); // 3..18 gün
  const attenuation = Math.min(1.05, (0.25 + rng() * 0.65) * P.attenMul); // tedarik->deşarj aktarımı
  const phase = rng() * Math.PI * 2;
  const labLag = 2 + Math.floor(rng() * 8) + P.labLagAdd;

  // Yağış: gerçek Open-Meteo dizisi verildiyse o, yoksa tohumlu simülasyon
  let rain = [];
  if (rainOverride && rainOverride.length === DAYS) {
    rain = rainOverride.slice();
  } else {
    let rw = 4;
    for (let d = 0; d < DAYS; d++) {
      rw = Math.max(0, rw + (rng() - 0.52) * 5);
      rain.push(Math.max(0, rw + (rng() < 0.12 ? rng() * 22 : 0)));
    }
  }
  if (scenarioId === "rain") rain = rain.map((v, d) => v * (d > 54 && d < 82 ? 3.0 : 1.15));

  // Tedarik (sistemik antibiyotik alımı, göreli birim)
  let walk = 0;
  const supply = [];
  const supplyNoBump = []; // flu senaryosu: atık su bu yalancı-tedarikten beslenmez
  for (let d = 0; d < DAYS; d++) {
    walk += (rng() - 0.5) * 3;
    let v = 100 + 16 * Math.sin((2 * Math.PI * d) / 84 + phase) + walk * 0.35 + (rng() - 0.5) * 7;
    supplyNoBump.push(Math.max(35, v));
    if (scenarioId === "supply" || scenarioId === "flu") v += bump(d, 70, 8, P.supplyAmp);
    supply.push(Math.max(35, v));
  }

  // Atık su izi: gecikmeli tedarik + bağımsız kaynaklar - yağış seyrelmesi
  const wastewater = [];
  for (let d = 0; d < DAYS; d++) {
    const src = (scenarioId === "flu" ? supplyNoBump : supply)[Math.max(0, d - trueLag)];
    let v = 26 + attenuation * (src - 100) * 0.85 + 6 * Math.sin((2 * Math.PI * d) / 61 + phase * 2) + (rng() - 0.5) * 9;
    if (scenarioId === "spike") v += bump(d, 81, 3, 74);
    v /= 1 + rain[d] / 26; // seyrelme
    wastewater.push(Math.max(3, v));
  }

  // Lab: direnç geni göreli bolluğu. Atık sudan gecikmeli + kendi dinamiği.
  let labWalk = 0;
  const lab = [];
  for (let d = 0; d < DAYS; d++) {
    labWalk += (rng() - 0.5) * 1.6;
    const src = wastewater[Math.max(0, d - labLag)];
    let v = 34 + (src - 26) * 0.33 * P.labGain + labWalk + (rng() - 0.5) * 6;
    if (scenarioId === "arg") v += bump(d, 77, 9, P.argAmp); // arıtma sonrası zenginleşme deseni
    lab.push(Math.max(8, v));
  }

  return {
    supply: smooth(supply), wastewater: smooth(wastewater), lab: smooth(lab), rain,
    rainSourceKey: rainOverride ? "live" : "sim",
    rainSource: rainOverride ? "gerçek (Open-Meteo)" : "simülasyon",
    trueLag, labLag, attenuation, abxClass,
  };
}

// 0-100 aralığına ölçekle (her seri kendi içinde; grafik karşılaştırması için)
export function toIndex(arr) {
  const mn = Math.min(...arr), mx = Math.max(...arr), rg = mx - mn || 1;
  return arr.map((v) => ((v - mn) / rg) * 100);
}

export function pearson(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 8) return 0;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}

// b'nin a'yı kaç gün sonra izlediğini 0..maxLag aralığında tara.
export function lagScan(a, b, maxLag = 21) {
  const rows = [];
  for (let lag = 0; lag <= maxLag; lag++) {
    const aa = a.slice(0, a.length - lag);
    const bb = b.slice(lag);
    rows.push({ lag, r: pearson(aa, bb) });
  }
  return rows;
}

export function percentile(arr, p) {
  const s = [...arr].sort((x, y) => x - y);
  const i = Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)));
  return s[i];
}

// Şeffaf kural tabanı (kara kutu skor yok):
// Her katman son 7 gün ortalaması kendi geçmişinin %80'ini aştıysa işaretlenir.
// Örnekleme önceliği = kaç katman aynı anda işaretli. Salgın iddiası YOK.
export function analyze(series, visible = { supply: true, wastewater: true, lab: true }) {
  const last7 = (arr) => arr.slice(-7).reduce((s, v) => s + v, 0) / 7;
  const keys = [
    { key: "wastewater", label: "Atık su izi", unit: "göreli birim" },
    { key: "supply", label: "Antibiyotik alımı", unit: "göreli birim" },
    { key: "lab", label: "Direnç geni", unit: "göreli bolluk" },
  ];
  const checks = keys.map((k) => {
    const val = last7(series[k.key]);
    const p80 = percentile(series[k.key], 0.8);
    const hi = val > p80;
    return { ...k, val, p80, hi, pct: Math.round((series[k.key].filter((v) => v <= val).length / series[k.key].length) * 100) };
  });
  // Katman görünürlüğü karara da yansır: kapal katman ne sayıya ne skora girer.
  const activeChecks = checks.filter((c) => visible?.[c.key] !== false);
  const denom = activeChecks.length;
  const count = activeChecks.filter((c) => c.hi).length;
  // Nokta bazlı anomali skoru (0-100): aktif katmanların yüzdelik sırasının ortalaması.
  // Eşikler: <40 normal, 40-69 izleme, >=70 yüksek öncelik.
  const score = denom ? Math.round(activeChecks.reduce((s, c) => s + c.pct, 0) / denom) : 0;
  const tier =
    count >= 3 ? { level: 3, labelKey: "tier3" } :
    count === 2 ? { level: 2, labelKey: "tier2" } :
    count === 1 ? { level: 1, labelKey: "tier1" } :
    { level: 0, labelKey: "tier0" };

  // Gecikme taraması düzeyler değil GÜNLÜK DEĞİŞİMLER üzerinden yapılır:
  // mevsim pürüzlülüğü düzey korelasyonunu şişirip tüm gecikmeleri "iyi" gösterirdi.
  const diff = (a) => a.slice(1).map((v, i) => v - a[i]);
  const sScan = lagScan(diff(series.supply), diff(series.wastewater));
  const lScan = lagScan(diff(series.wastewater), diff(series.lab));
  const best = (rows) => rows.reduce((m, r) => (r.r > m.r ? r : m), rows[0]);
  const sBest = best(sScan), lBest = best(lScan);
  const closeLags = sScan.filter((r) => r.r >= sBest.r - 0.08).map((r) => r.lag);

  return { checks, activeChecks, count, denom, score, tier, sScan, lScan, sBest, lBest, sClose: closeLags, rainLast7: last7(series.rain) };
}

// Tam geçmiş üzerinde olay listesi (eski prototipteki CRIT/TRIPLE/CONC/PROC/LAB/DIL
// mantığının sade karşılığı) + "erken kazanç": bileşik işaretin (2+ katman),
// tek katmanın katı eşiğini (p90) aştığı günden kaç gün önce belirdiği.
export function rollingEvents(series) {
  const keys = ["supply", "wastewater", "lab"];
  const n = series.supply.length;
  const last7mean = (arr, d) => arr.slice(Math.max(0, d - 6), d + 1).reduce((s, v) => s + v, 0) / Math.min(7, d + 1);
  const hiAt = (key, d, p) => {
    const hist = series[key].slice(0, Math.max(14, d - 6));
    return last7mean(series[key], d) > percentile(hist, p);
  };
  const events = [];
  let prevCount = 0, prevHi = {}, lastDil = -99;
  let firstComposite = null, firstSingle90 = null;
  const pctAt = (key, d) => {
    const hist = series[key].slice(0, Math.max(14, d - 6));
    const v = last7mean(series[key], d);
    return (hist.filter((x) => x <= v).length / hist.length) * 100;
  };
  const scoreAt = (d) => Math.round(keys.reduce((s, k) => s + pctAt(k, d), 0) / keys.length);
  for (let d = 20; d < n; d++) {
    const hi = {};
    for (const k of keys) hi[k] = hiAt(k, d, 0.8);
    const count = keys.filter((k) => hi[k]).length;
    const dayScore = scoreAt(d);
    if (count >= 2 && firstComposite == null) firstComposite = d;
    if (firstSingle90 == null && keys.some((k) => hiAt(k, d, 0.9))) firstSingle90 = d;
    if (count === 3 && prevCount < 3) events.push({ day: d, code: "TRIPLE", score: dayScore });
    else if (count >= 2 && prevCount < 2) events.push({ day: d, code: "OVERLAP", score: dayScore });
    if (hi.wastewater && !prevHi.wastewater) events.push({ day: d, code: "CONC", score: dayScore });
    if (hi.lab && !prevHi.lab) events.push({ day: d, code: "LAB", score: dayScore });
    if (hi.supply && !prevHi.supply) events.push({ day: d, code: "PROC", score: dayScore });
    if (series.rain[d] > 25 && d >= 7 && series.wastewater[d] < series.wastewater[d - 7] * 0.85 && d - lastDil > 10) {
      events.push({ day: d, code: "DIL", score: dayScore }); lastDil = d;
    }
    prevCount = count; prevHi = hi;
  }
  const gain = firstComposite != null && firstSingle90 != null ? firstSingle90 - firstComposite : null;
  return { events: events.slice(0, 16), gain, firstComposite, firstSingle90 };
}

export const fmtDate = (d) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(d);
export const fmtDateLong = (d) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "short" }).format(d);
