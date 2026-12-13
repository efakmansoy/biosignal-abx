// Canlı gerçek veri katmanları (tarayıcıdan, anahtarsız, CORS açık kaynaklar).
// Hepsi başarısız olursa uygulama çökmez: simülasyon yağışına / gömülü
// bilgi kartına düşer ve rozetler bunu söyler.

export async function fetchRain90(lat, lon, signal) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&daily=precipitation_sum,temperature_2m_mean&past_days=90&forecast_days=1&timezone=Europe%2FIstanbul`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error("Open-Meteo " + r.status);
  const j = await r.json();
  const rain = j.daily.precipitation_sum.map((v) => v ?? 0);
  const temp = j.daily.temperature_2m_mean.map((v) => v ?? null);
  // API bugün dahil 91 gün döndürebilir; son 90 günü al, seriyle hizala.
  return { rain: rain.slice(-90), temp: temp.slice(-90), fromApi: j.daily.time.slice(-90) };
}

const PEERS = [
  ["Romanya", "ROU"], ["İspanya", "ESP"], ["İtalya", "ITA"], ["Fransa", "FRA"],
  ["Polonya", "POL"], ["Hırvatistan", "HRV"], ["Birleşik Krallık", "GBR"], ["Almanya", "DEU"],
];

// 12.12.2026'da canlı çekilen WHO GLASS değerleri (ağ yoksa yedek olarak gösterilir)
export const PEERS_FALLBACK = [
  { country: "Romanya", code: "ROU", year: 2023, value: 29.61 },
  { country: "İspanya", code: "ESP", year: 2023, value: 25.54 },
  { country: "İtalya", code: "ITA", year: 2023, value: 25.36 },
  { country: "Fransa", code: "FRA", year: 2023, value: 24.54 },
  { country: "Polonya", code: "POL", year: 2023, value: 24.07 },
  { country: "Hırvatistan", code: "HRV", year: 2023, value: 21.62 },
  { country: "Birleşik Krallık", code: "GBR", year: 2023, value: 17.08 },
  { country: "Almanya", code: "DEU", year: 2023, value: 13.70 },
];

export async function fetchConsumptionPeers(signal) {
  const url = "https://ourworldindata.org/grapher/antibiotic-consumption-rate.csv?csvType=full&useColumnShortNames=true&v=1";
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error("OWID " + r.status);
  const text = await r.text();
  const lines = text.split("\n").filter(Boolean);
  const byCode = new Map();
  for (const line of lines.slice(1)) {
    const parts = line.split(",");
    if (parts.length < 4) continue;
    const code = parts[1];
    const year = parseInt(parts[2], 10);
    const value = parseFloat(parts[3]);
    if (!code || isNaN(year) || isNaN(value)) continue;
    const prev = byCode.get(code);
    if (!prev || year > prev.year) byCode.set(code, { code, year, value });
  }
  const present = byCode.has("TUR");
  const rows = PEERS.filter(([, c]) => byCode.has(c)).map(([country, code]) => ({
    country, code, year: byCode.get(code).year, value: byCode.get(code).value,
  })).sort((a, b) => b.value - a.value);
  if (!rows.length) throw new Error("boş veri");
  return { rows, turkeyPresent: present, live: true };
}

// OSM Overpass canlı listesinden isimli tesisler (ağ:CORS izin verirse).
export async function fetchOsmSites(signal) {
  const q = `[out:json][timeout:45];(node["man_made"="wastewater_plant"]["name"](36,26,42.5,45);way["man_made"="wastewater_plant"]["name"](36,26,42.5,45););out center tags 500;`;
  const r = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST", signal,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "data=" + encodeURIComponent(q),
  });
  if (!r.ok) throw new Error("Overpass " + r.status);
  const j = await r.json();
  const seen = new Set();
  const out = [];
  for (const e of j.elements) {
    const name = e.tags?.name; const lat = e.lat ?? e.center?.lat; const lon = e.lon ?? e.center?.lon;
    if (!name || lat == null || /arıtma|atık ?su|kanalizasyon|tesis/i.test(name) === false) continue;
    const key = name.toLowerCase() + lat.toFixed(2);
    if (seen.has(key)) continue; seen.add(key);
    out.push({ id: e.id, name, city: e.tags["addr:city"] || "", operator: e.tags.operator || "", lat, lon, kind: "evsel" });
  }
  return out;
}
