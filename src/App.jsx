import { useEffect, useMemo, useRef, useState } from "react";
import MapView from "./components/MapView.jsx";
import MainChart from "./components/MainChart.jsx";
import { SITES } from "./data/sites.js";
import { SCENARIOS, DAYS, makeDates, generateSeries, toIndex, analyze, rollingEvents } from "./lib/sim.js";
import { fetchRain90, fetchConsumptionPeers, PEERS_FALLBACK, fetchOsmSites } from "./lib/api.js";
import { STR, fill } from "./lib/i18n.js";
import { EXTRA } from "./lib/strings2.js";
import { MORE } from "./lib/strings3.js";

const COLORS = { supply: "#b45309", wastewater: "#0f766e", lab: "#5b4db5", rain: "#5b84a8" };
const ABX_KEYS = ["fluoro", "beta", "macro", "sulfa"];
const KIND_KEYS = {
  "evsel": "kindDomestic",
  "evsel · yaz nüfusu": "kindSummer",
  "evsel + sanayi karışık": "kindMixed",
  "endüstriyel": "kindIndustrial",
};
// Kör nokta katmanı (simülasyon): gerçek tesislerin yakınlarına yerleştirilir.
const BLIND_DEFS = [
  { siteId: 191095491, dLat: 0.07, dLon: 0.07, typeKey: "bay" },
  { siteId: 467596296, dLat: 0.05, dLon: -0.06, typeKey: "cso" },
  { siteId: 187706599, dLat: -0.05, dLon: -0.04, typeKey: "cso" },
  { siteId: 180673012, dLat: 0.04, dLon: 0.05, typeKey: "industrial" },
  { siteId: 371988197, dLat: -0.04, dLon: 0.06, typeKey: "industrial" },
  { siteId: 312979465, dLat: -0.06, dLon: -0.03, typeKey: "tourism" },
  { siteId: 117631436, dLat: 0.05, dLon: -0.05, typeKey: "tourism" },
  { siteId: 232144544, dLat: 0.06, dLon: 0.04, typeKey: "bay" },
  { siteId: 12411922592, dLat: -0.05, dLon: 0.03, typeKey: "bay" },
  { siteId: 186752130, dLat: -0.04, dLon: -0.06, typeKey: "tourism" },
  { siteId: 215445492, dLat: 0.05, dLon: 0.04, typeKey: "cso" },
  { siteId: 419564828, dLat: 0.04, dLon: -0.05, typeKey: "industrial" },
];

function loadPersisted() {
  try { return JSON.parse(localStorage.getItem("biosignal-state") || "{}"); } catch { return {}; }
}

function Popup({ title, onClose, children, closeLabel }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal modal--sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="modal-top">
          <h2>{title}</h2>
          <button className="btn" onClick={onClose}>{closeLabel}</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function lagVerdictPlain(best, close, fromLabel, toLabel, t) {
  const r = best.r;
  if (r < 0.3) return <><b>{t.lagWeak1}</b> {fill(t.lagWeak2, { from: fromLabel, to: toLabel })}</>;
  if (r < 0.6) {
    const lo = Math.min(...close), hi = Math.max(...close);
    return <><b>{t.lagMid1}</b> {t.lagMidStart} <b>{lo}–{hi} {t.days}</b> {t.lagMidEnd}</>;
  }
  return <><b>{t.lagStrong1}</b> {t.lagStrongStart} <b>{best.lag} {t.days}</b> {t.lagStrongEnd}</>;
}

function LagBox({ title, sub, scan, best, close, fromLabel, toLabel, onInfo, t }) {
  const maxR = Math.max(0.15, ...scan.map((s) => s.r));
  return (
    <div className="lag-box">
      <div className="lag-title-row">
        <h3>{title}</h3>
        <button className="info-btn" onClick={onInfo} aria-label="?">?</button>
      </div>
      <p className="sub">{sub}</p>
      <div className="lag-bars" aria-hidden="true">
        {scan.map((s) => (
          <i key={s.lag} className={s.lag === best.lag ? "best" : close.includes(s.lag) ? "near" : ""}
            style={{ height: `${Math.max(4, (Math.max(0, s.r) / maxR) * 100)}%` }} />
        ))}
      </div>
      <div className="lag-scale"><span>{t.lagScale0}</span><span>{t.lagScale7}</span><span>{t.lagScale14}</span><span>{t.lagScale21}</span></div>
      <p className="lag-verdict">{lagVerdictPlain(best, close, fromLabel, toLabel, t)}</p>
    </div>
  );
}

function ChartInfo({ t }) {
  const c = t.chartInfo;
  return (<>
    <p>{c.intro}</p>
    <ul>
      {c.items.map((it) => (
        <li key={it.key}><b style={{ color: COLORS[it.key] }}>{it.label}:</b> {it.text}</li>
      ))}
    </ul>
    <p>{c.pScale}</p>
    <p>{c.pHover}</p>
    <p><b>{c.pRule}</b></p>
  </>);
}

function AboutPage({ t }) {
  const a = t.about;
  return (
    <main className="page">
      <h1>{a.title}</h1>
      <p className="page-lead">{a.lead}</p>
      <h2>{a.whyTitle}</h2>
      <p>{a.why1}</p>
      <p>{a.why2}</p>
      <div className="page-cols">
        <div className="page-box">
          <h3>{a.doesTitle}</h3>
          <ul>{a.does.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
        <div className="page-box">
          <h3>{a.doesntTitle}</h3>
          <ul>{a.doesnt.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      </div>
      <h2>{a.simTitle}</h2>
      <p>{a.simBody}</p>
      <h2>{a.honestTitle}</h2>
      <ul>{a.honest.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </main>
  );
}

function SourcesPage({ t, peers }) {
  const s = t.sources;
  const tagCls = (tag) => tag === "real" ? "tag-real" : tag === "live" ? "tag-live" : "tag-sim";
  const tagTxt = (tag) => tag === "real" ? s.tagReal : tag === "live" ? s.tagLive : s.tagSim;
  return (
    <main className="page">
      <h1>{s.title}</h1>
      <p className="page-lead">{s.lead}</p>
      <table className="src-table">
        <tbody>
          {s.rows.map((r, i) => (
            <tr key={i}>
              <td>{r.name} <span className={tagCls(r.tag)}>{tagTxt(r.tag)}</span></td>
              <td>{r.body}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{s.limitsTitle}</h2>
      <ul>{s.limits.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <h2>{s.roadmapTitle}</h2>
      <ul>{s.roadmap.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <p className="muted">{s.arch}</p>
      <p className="muted">{peers.live ? s.countryNoteLive : s.countryNoteCached}</p>
    </main>
  );
}

export default function App() {
  const persisted = useMemo(loadPersisted, []);
  const [lang, setLang] = useState(() => {
    const q = new URLSearchParams(window.location.search).get("lang");
    return q === "en" || q === "tr" ? q : localStorage.getItem("biosignal-lang") || "tr";
  });
  const t = { ...STR[lang], ...EXTRA[lang], ...MORE[lang] };
  const locale = lang === "en" ? "en-GB" : "tr-TR";
  const fmtDay = (d) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(d);
  const fmtLong = (d) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", weekday: "short" }).format(d);

  // Derin-link parametreleri (jüri paylaşımı + video çekimi için):
  // ?lang=en&scenario=rain&day=70&site=187706599&blind=1&view=sources
  const qp = new URLSearchParams(window.location.search);
  const validScenarios = SCENARIOS.map((s) => s.id);
  const [view, setView] = useState(["analysis", "about", "sources"].includes(qp.get("view")) ? qp.get("view") : "analysis");
  const [sites, setSites] = useState(SITES);
  const [sitesOriginKey, setSitesOriginKey] = useState("embedded");
  const [osmMsg, setOsmMsg] = useState(null);
  const [selectedId, setSelectedId] = useState(() => {
    const q = parseInt(qp.get("site"), 10);
    return Number.isFinite(q) ? q : persisted.selectedId || 191095491;
  });
  const [scenario, setScenario] = useState(() =>
    validScenarios.includes(qp.get("scenario")) ? qp.get("scenario") : persisted.scenario || "supply");
  const [visible, setVisible] = useState(persisted.visible || { supply: true, wastewater: true, lab: true });
  const [showBlind, setShowBlind] = useState(qp.get("blind") === "1" || !!persisted.showBlind);
  const [scrubDay, setScrubDay] = useState(() => {
    const q = parseInt(qp.get("day"), 10);
    return Number.isFinite(q) ? Math.min(DAYS - 1, Math.max(29, q)) : DAYS - 1;
  });
  const [scrubPlaying, setScrubPlaying] = useState(false);
  const [rainCache, setRainCache] = useState({});
  const [peers, setPeers] = useState({ rows: PEERS_FALLBACK, live: false, turkeyPresent: false });
  const [popup, setPopup] = useState(null);
  const [manualMode, setManualMode] = useState(qp.get("manual") === "1");
  const [manualBySite, setManualBySite] = useState({});
  const [abxClass, setAbxClass] = useState(() =>
    ABX_KEYS.includes(qp.get("abx")) ? qp.get("abx") : ABX_KEYS.includes(persisted.abxClass) ? persisted.abxClass : "fluoro");
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimer = useRef(null);
  const showToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 3200);
  };
  const [demoStep, setDemoStep] = useState(null);
  const [demoAuto, setDemoAuto] = useState(true);
  const rainInflight = useRef(new Set());

  const dates = useMemo(makeDates, []);
  const site = sites.find((s) => s.id === selectedId) || sites[0];

  useEffect(() => {
    localStorage.setItem("biosignal-lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("biosignal-state", JSON.stringify({ selectedId, scenario, visible, showBlind, manualMode, abxClass }));
  }, [selectedId, scenario, visible, showBlind, manualMode, abxClass]);

  useEffect(() => {
    const ctl = new AbortController();
    fetchConsumptionPeers(ctl.signal).then(setPeers).catch(() => {});
    return () => ctl.abort();
  }, []);

  useEffect(() => {
    if (!site || rainCache[site.id] || rainInflight.current.has(site.id)) return;
    rainInflight.current.add(site.id);
    const ctl = new AbortController();
    fetchRain90(site.lat, site.lon, ctl.signal)
      .then((r) => setRainCache((c) => ({ ...c, [site.id]: r.rain })))
      .catch(() => setRainCache((c) => ({ ...c, [site.id]: null })))
      .finally(() => rainInflight.current.delete(site.id));
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site?.id]);

  useEffect(() => {
    if (!scrubPlaying) return;
    const iv = setInterval(() => {
      setScrubDay((d) => {
        if (d >= DAYS - 1) { setScrubPlaying(false); return d; }
        return d + 1;
      });
    }, 650);
    return () => clearInterval(iv);
  }, [scrubPlaying]);

  const refreshOsm = async () => {
    setOsmMsg({ key: "refreshing" });
    try {
      const list = await fetchOsmSites();
      if (list.length > 5) {
        setSites(list.slice(0, 160));
        setSitesOriginKey("live");
        setOsmMsg({ key: "found", n: list.length });
        showToast(fill(t.osmFound, { n: list.length }));
        if (!list.some((s) => s.id === selectedId)) setSelectedId(list[0].id);
      } else throw new Error("az");
    } catch {
      setOsmMsg({ key: "fail" });
      showToast(t.osmFail);
    }
  };

  const rainOverride = rainCache[site?.id] || null;
  const seriesFull = useMemo(() => (site ? generateSeries(site, scenario, rainOverride, abxClass) : null), [site, scenario, rainOverride, abxClass]);
  const sliceSeries = (s, end) => ({
    supply: s.supply.slice(0, end + 1), wastewater: s.wastewater.slice(0, end + 1),
    lab: s.lab.slice(0, end + 1), rain: s.rain.slice(0, end + 1),
    rainSourceKey: s.rainSourceKey,
  });
  const series = useMemo(() => (seriesFull ? sliceSeries(seriesFull, scrubDay) : null), [seriesFull, scrubDay]);
  const indexedFull = useMemo(() => {
    if (!seriesFull) return null;
    return { supply: toIndex(seriesFull.supply), wastewater: toIndex(seriesFull.wastewater), lab: toIndex(seriesFull.lab) };
  }, [seriesFull]);
  const indexed = useMemo(() => {
    if (!indexedFull) return null;
    return {
      supply: indexedFull.supply.slice(0, scrubDay + 1),
      wastewater: indexedFull.wastewater.slice(0, scrubDay + 1),
      lab: indexedFull.lab.slice(0, scrubDay + 1),
    };
  }, [indexedFull, scrubDay]);
  const datesSliced = dates.slice(0, scrubDay + 1);
  const result = useMemo(() => (series ? analyze(series, visible) : null), [series, visible]);
  const eventsFull = useMemo(() => (seriesFull ? rollingEvents(seriesFull) : null), [seriesFull]);

  const manual = site ? manualBySite[site.id] || null : null;
  useEffect(() => {
    if (manualMode && site && !manualBySite[site.id] && seriesFull) {
      const last = (k) => seriesFull[k][seriesFull[k].length - 1];
      setManualBySite((m) => (m[site.id] ? m : {
        ...m,
        [site.id]: {
          trace: Math.round(last("wastewater")), supplyDelta: 0,
          lab: Math.round(last("lab")), rain: Math.round(last("rain")), removal: 50,
        },
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualMode, site?.id, seriesFull]);

  const manualCalc = useMemo(() => {
    if (!manualMode || !manual || !seriesFull) return null;
    const last = (k) => seriesFull[k][seriesFull[k].length - 1];
    const rankOf = (key, val) => Math.round((seriesFull[key].filter((v) => v <= val).length / seriesFull[key].length) * 100);
    const supplyVal = last("supply") * (1 + manual.supplyDelta / 100);
    const diluted = manual.trace / (1 + manual.rain / 26);
    const remaining = diluted * (1 - manual.removal / 100);
    const comps = {
      wastewater: rankOf("wastewater", remaining),
      supply: rankOf("supply", supplyVal),
      lab: rankOf("lab", manual.lab),
    };
    const vis = Object.keys(comps).filter((k) => visible[k]);
    const score = Math.round(vis.reduce((s, k) => s + comps[k], 0) / Math.max(1, vis.length));
    return { comps, score, remaining, supplyVal, vis };
  }, [manualMode, manual, seriesFull, visible]);

  const mapSites = useMemo(() => sites.map((s) => {
    const full = generateSeries(s, scenario, rainCache[s.id] || null, abxClass);
    const a = analyze(sliceSeries(full, scrubDay), visible);
    const isManualSite = manualMode && manualCalc && s.id === site?.id;
    const score = isManualSite ? manualCalc.score : a.score;
    const level = score >= 70 ? 3 : score >= 40 ? 1 : 0;
    return { ...s, score, tier: { level, labelKey: level === 3 ? "tier3" : level === 1 ? "tier1" : "tier0" } };
  }), [sites, scenario, rainCache, scrubDay, manualMode, manualCalc, site?.id, visible, abxClass]);

  const blinds = useMemo(() => {
    const byId = new Map([...SITES, ...sites].map((s) => [s.id, s]));
    return BLIND_DEFS.filter((b) => byId.has(b.siteId)).map((b, i) => {
      const s = byId.get(b.siteId);
      return { ...b, code: `KN-${String(i + 1).padStart(2, "0")}`, lat: s.lat + b.dLat, lon: s.lon + b.dLon };
    });
  }, [sites]);

  const maxPeer = Math.max(...peers.rows.map((r) => r.value), 1);
  const rainLast30 = seriesFull ? seriesFull.rain.slice(Math.max(0, scrubDay - 29), scrubDay + 1) : [];
  const rainMax30 = Math.max(8, ...rainLast30);
  const kindLabel = site ? (t[KIND_KEYS[site.kind] || ""] || site.kind || "") : "";
  const isSummer = site?.kind === "evsel · yaz nüfusu";

  // Hizalama kanıtı verisi (belirsizlik aralığıyla)
  const proof = useMemo(() => {
    if (!series || !result || !indexedData(indexed)) return null;
    const r0 = result.sScan.find((x) => x.lag === 0)?.r ?? 0;
    const idxMax = (arr) => arr.indexOf(Math.max(...arr));
    const d1 = idxMax(series.supply), d2 = idxMax(series.wastewater), d3 = idxMax(series.lab);
    let bestRun = null, cur = null, bestRun3 = null, cur3 = null;
    for (let i = 0; i < datesSliced.length; i++) {
      const both = indexed.supply[i] > 65 && indexed.wastewater[i] > 65;
      if (both) { if (!cur) cur = { from: i, to: i }; else cur.to = i; }
      else { if (cur && (!bestRun || cur.to - cur.from > bestRun.to - bestRun.from)) bestRun = cur; cur = null; }
      const all3 = both && indexed.lab[i] > 65;
      if (all3) { if (!cur3) cur3 = { from: i, to: i }; else cur3.to = i; }
      else { if (cur3 && (!bestRun3 || cur3.to - cur3.from > bestRun3.to - bestRun3.from)) bestRun3 = cur3; cur3 = null; }
    }
    if (cur && (!bestRun || cur.to - cur.from > bestRun.to - bestRun.from)) bestRun = cur;
    if (cur3 && (!bestRun3 || cur3.to - cur3.from > bestRun3.to - bestRun3.from)) bestRun3 = cur3;
    const spread = Math.max(d1, d2, d3) - Math.min(d1, d2, d3);
    return { r0, rBest: result.sBest.r, lag: result.sBest.lag, close: result.sClose, d1, d2, d3, bestRun, bestRun3, spread };
  }, [series, result, indexed, datesSliced]);
  function indexedData(x) { return x && x.supply; }
  const rWord = (r) => r < 0.3 ? t.rWeak : r < 0.6 ? t.rMid : t.rStrong;

  const coverage = site ? {
    chem: t.covSimWeekly,
    flow: site.id % 3 === 0 ? t.covFlowNo : t.covFlowYes,
    qpcr: t.covSimDelayed,
  } : null;

  const activeCount = Object.values(visible).filter(Boolean).length;
  const abxShort = (t.abxClasses?.[abxClass] || "").split(" (")[0];
  const rationale = !result ? "" :
    activeCount < 3 ? fill(t.ratMissing, { a: activeCount, d: 3 }) :
    result.checks.find((c) => c.key === "wastewater")?.hi && !result.checks.find((c) => c.key === "supply")?.hi
      ? fill(t.ratUnexplained, { abx: abxShort }) :
    result.rainLast7 > 12 && !result.checks.find((c) => c.key === "wastewater")?.hi &&
      (result.checks.find((c) => c.key === "supply")?.hi || result.checks.find((c) => c.key === "lab")?.hi)
      ? fill(t.ratRain, { mm: result.rainLast7.toFixed(1) }) :
    result.count >= 2 ? fill(t.ratTriple, { n: result.count, abx: abxShort }) :
    result.count === 1 ? t.ratWatch : t.ratNormal;
  const topSites = [...mapSites].sort((a, b) => b.score - a.score).slice(0, 3);
  const priorityCount = mapSites.filter((s) => s.tier.level >= 2).length;
  const watchCount = mapSites.filter((s) => s.tier.level === 1).length;

  // ---------- Demo turu ----------
  const steps = t.demoSteps;
  const finishDemo = () => {
    setDemoStep(null); setPopup(null); setScrubDay(DAYS - 1); setScrubPlaying(false);
  };
  const runAction = (action) => {
    switch (action) {
      case "selectIzmir": setSelectedId(187706599); setScrubDay(DAYS - 1); setView("analysis"); break;
      case "blindOn": setShowBlind(true); break;
      case "openChartInfo": setPopup("chart"); break;
      case "openLagProof": setPopup("proof"); break;
      case "scrubPast": setScrubDay(70); break;
      case "scenarioSpike": setScenario("spike"); setScrubDay(DAYS - 1); break;
      case "openEvents": setPopup("events"); break;
      case "openCountry": setPopup("country"); break;
      default: break;
    }
  };
  const goStep = (i) => {
    if (i >= steps.length) { finishDemo(); return; }
    setPopup(null);
    setDemoStep(i);
    runAction(steps[i].action);
  };
  useEffect(() => {
    if (demoStep == null || !demoAuto) return;
    const tm = setTimeout(() => goStep(demoStep + 1), 9000);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoStep, demoAuto]);
  const hl = (name) => (demoStep != null && steps[demoStep]?.target === name ? " tour-hl" : "");

  const exportJson = () => {
    if (!site || !result) return;
    const data = {
      exportedAt: new Date().toISOString(), site: site.name, siteId: site.id, city: site.city, kind: site.kind,
      scenario, abxClass, abxGene: t.abxGenes?.[abxClass] || null,
      scrubDay, date: dates[scrubDay]?.toISOString(), viewedDayIsToday: scrubDay === DAYS - 1,
      visible, activeLayers: activeCount, showBlind,
      tier: result.tier.level, tierLabel: result.tier.labelKey, count: result.count, denom: result.denom, score: result.score,
      checks: result.checks.map((c) => ({ key: c.key, high: c.hi, last7: c.val, pct: c.pct, active: visible[c.key] !== false })),
      coverage, rainSource: seriesFull?.rainSourceKey || null, rainLast7: result.rainLast7,
      lagSupplyToWastewater: { bestLagDays: result.sBest.lag, r: result.sBest.r, closeLags: result.sClose },
      lagWastewaterToLab: { bestLagDays: result.lBest.lag, r: result.lBest.r },
      alignmentProof: proof ? {
        rSameDay: proof.r0, rBest: proof.rBest, bestLag: proof.lag, closeLags: proof.close,
        overlapWindow: proof.bestRun, tripleWindow: proof.bestRun3, peakSpreadDays: proof.spread,
      } : null,
      manual: manualMode && manualCalc ? { score: manualCalc.score, components: manualCalc.comps, remainingTrace: manualCalc.remaining } : null,
      topSites: topSites.map((s) => ({ id: s.id, name: s.name, city: s.city, score: s.score, tier: s.tier.level })),
      prioritySiteCount: priorityCount, watchSiteCount: watchCount, totalSites: sites.length,
      peers: { live: peers.live, turkeyPresent: peers.turkeyPresent },
      events: eventsFull?.events || [], earlyGainDays: eventsFull?.gain ?? null,
      note: "Sentetik simülasyon + gerçek OSM/Open-Meteo/WHO katmanları; skor mutlak risk değildir.",
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `biosignal-${site.id}-${scenario}.json`; a.click();
    URL.revokeObjectURL(url);
    showToast(t.toastJson);
  };
  const resetAll = () => {
    localStorage.removeItem("biosignal-state");
    setSelectedId(191095491); setScenario("supply");
    setVisible({ supply: true, wastewater: true, lab: true });
    setShowBlind(false); setManualMode(false); setManualBySite({}); setAbxClass("fluoro");
    setScrubDay(DAYS - 1); setPopup(null); setDemoStep(null);
    showToast(t.toastReset);
  };

  const osmMsgText = osmMsg?.key === "refreshing" ? t.refreshing
    : osmMsg?.key === "found" ? fill(t.osmFound, { n: osmMsg.n })
    : osmMsg?.key === "fail" ? t.osmFail : "";

  return (
    <div className="rootwrap">
      <header className="app-head">
        <div className="brand">
          <span className="brand-name">BioSignal<em>-ABX</em></span>
        </div>
        <nav className="view-tabs" aria-label="Views">
          <button className="tab" aria-pressed={view === "analysis"} onClick={() => setView("analysis")}>{t.tabs.analysis}</button>
          <button className="tab" aria-pressed={view === "about"} onClick={() => setView("about")}>{t.tabs.about}</button>
          <button className="tab" aria-pressed={view === "sources"} onClick={() => setView("sources")}>{t.tabs.sources}</button>
        </nav>
        <div className="head-spacer" />
        <button className="btn" onClick={() => { setView("analysis"); goStep(0); }}>{t.demoBtn}</button>
        <div className="lang-toggle" role="group" aria-label="Language">
          <button aria-pressed={lang === "tr"} onClick={() => setLang("tr")}>TR</button>
          <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
        </div>
        <span className="badge badge--sim"><span className="dot" />{t.badgeSim}</span>
      </header>

      {view === "about" && <AboutPage t={t} />}
      {view === "sources" && <SourcesPage t={t} peers={peers} />}

      {view === "analysis" && site && series && result && (
       <>
        <section className="kpi-ribbon" aria-label="Özet">
          <span><b>{sites.length}</b> {t.kpiSites}<span className="kpi-sep"> · </span></span>
          <span><b style={{ color: priorityCount ? "#b42318" : undefined }}>{priorityCount}</b> {t.kpiPriority}{watchCount > 0 && <> · +{watchCount} {t.kpiWatch}</>}<span className="kpi-sep"> · </span></span>
          <span><b>{result.score}</b>/100 {t[result.tier.labelKey]}<span className="kpi-sep"> · </span></span>
          <span><b>{activeCount}/3</b> {activeCount === 3 ? t.kpiLayersFull : activeCount === 2 ? t.kpiLayersPartial : t.kpiLayersSingle}<span className="kpi-sep"> · </span></span>
          <span className="badge">{t.kanonPill}</span>
          <span>{scrubDay === DAYS - 1 ? t.kpiLive : `${fmtDay(dates[scrubDay])} • ${t.kpiPast}`}</span>
          <span className="kpi-quick"><span className="muted">{t.quickTitle}:</span>
            {topSites.map((s) => (
              <button key={s.id} className="kpi-chip" onClick={() => setSelectedId(s.id)} title={s.name}>{s.city || s.name.split(" ")[0]} · {s.score}</button>
            ))}
          </span>
        </section>
        <div className="shell">
          <div className="col-left">
            <section className={"panel map-panel" + hl("map")}>
              <div className="map-head">
                <h2>{t.mapTitle}</h2>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn" aria-pressed={showBlind} onClick={() => { const nv = !showBlind; setShowBlind(nv); if (nv) showToast(t.toastBlindOn); }}>{t.blindToggle}</button>
                  <button className="btn" onClick={refreshOsm}>{t.refreshList}</button>
                </div>
              </div>
              <MapView sites={mapSites} selectedId={site.id} onSelect={setSelectedId} lang={lang} blinds={blinds} showBlind={showBlind} />
              <div className="map-legend">
                <span><i style={{ background: "#6b726d" }} />{t.legendNormal}</span>
                <span><i style={{ background: "#b45309" }} />{t.legendSingle}</span>
                <span><i style={{ background: "#b42318" }} />{t.legendOften}</span>
                <span><i style={{ background: "#7a1f16" }} />{t.legendFirst}</span>
                {showBlind && <span><i className="lg-blind" />{t.blindToggle}</span>}
                <span style={{ marginLeft: "auto" }}>{sitesOriginKey === "live" ? t.liveOsm : t.embeddedOsm}</span>
              </div>
              {osmMsgText && <div style={{ padding: "0 14px 8px", fontSize: 11.5, color: "var(--muted)" }}>{osmMsgText}</div>}
            </section>

            <section className="panel site-card">
              <h3>{site.name}</h3>
              <p className="site-meta">{[site.city, site.operator, kindLabel].filter(Boolean).join(" · ")}
                {" · "}<a href={`https://www.openstreetmap.org/${site.id > 10000000000 ? "node" : "way"}/${site.id}`} target="_blank" rel="noreferrer">{t.mapRecord}</a>
              </p>
              <dl className="site-facts">
                <div><dt>{t.siteRain7}</dt><dd>{result.rainLast7.toFixed(1)} mm</dd></div>
                <div><dt>{t.rainData}</dt><dd>{series.rainSourceKey === "live" ? t.rainLive : t.rainSim}</dd></div>
              </dl>
              <div className="rain-strip" aria-hidden="true">
                {rainLast30.map((v, i) => <i key={i} style={{ height: `${Math.max(3, (v / rainMax30) * 100)}%` }} />)}
              </div>
              <p className="rain-cap">{t.rainCaption}</p>
            </section>
          </div>

          <div className="col-center">
            <section className={"panel" + hl("scenario")} style={{ padding: "10px 14px" }}>
              <div className="scenario-bar" role="group" aria-label="Scenario">
                <span className="sb-label">{t.scenarioLabel}</span>
                {SCENARIOS.map((s) => (
                  <button key={s.id} className="seg" aria-pressed={scenario === s.id} onClick={() => { setScenario(s.id); showToast(fill(t.toastScenario, { label: t.scenarios[s.id].label })); }}>{t.scenarios[s.id].label}</button>
                ))}
              </div>
              <p className="scenario-desc">{t.scenarios[scenario].desc} <span className="muted">{t.simNote}</span></p>
              <div style={{ marginTop: 8, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <button className="btn" aria-pressed={manualMode}
                  onClick={() => setManualMode((v) => !v)}>
                  {manualMode ? t.manualOff : t.manualOn}
                </button>
                <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12, color: "var(--muted)" }}>
                  {t.abxLabel}
                  <select className="abx-select" value={abxClass} onChange={(e) => setAbxClass(e.target.value)} aria-label={t.abxLabel}>
                    {ABX_KEYS.map((k) => <option key={k} value={k}>{t.abxClasses[k]}</option>)}
                  </select>
                </label>
                <span className="muted" style={{ fontSize: 11 }}>{t.abxNote}</span>
              </div>
            </section>

            {manualMode && manual && manualCalc && (
              <section className={"panel manual-panel" + hl("manual")}>
                <div className="scrub-row1">
                  <b>{t.manualTitle}</b>
                  <span className="muted">{t.manualHint}</span>
                </div>
                {[
                  { key: "trace", label: t.manualTrace, min: 0, max: 180, suffix: "" },
                  { key: "supplyDelta", label: t.manualSupply, min: -50, max: 100, suffix: "%" },
                  { key: "lab", label: t.manualLab, min: 0, max: 140, suffix: "" },
                  { key: "rain", label: t.manualRain, min: 0, max: 60, suffix: " mm" },
                  { key: "removal", label: t.manualRemoval, min: 0, max: 95, suffix: "%" },
                ].map((cfg) => (
                  <div key={cfg.key} className="manual-row">
                    <span className="manual-label">{cfg.label}</span>
                    <input type="range" className="manual-input" min={cfg.min} max={cfg.max} value={manual[cfg.key]}
                      onChange={(e) => setManualBySite((m) => ({ ...m, [site.id]: { ...manual, [cfg.key]: +e.target.value } }))} aria-label={cfg.label} />
                    <span className="manual-val">{manual[cfg.key]}{cfg.suffix}</span>
                  </div>
                ))}
                <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
                  {t.manualFormula} {t.remainTrace}: <b>{manualCalc.remaining.toFixed(1)}</b>
                </p>
                <div className="manual-score">
                  <span className="manual-score-num">{manualCalc.score}</span>
                  <span>
                    <b>{t.scoreWord}</b><br />
                    <span className="muted">{manualCalc.score >= 70 ? t.scoreHigh : manualCalc.score >= 40 ? t.scoreWatch : t.scoreNormal}</span>
                  </span>
                  <span style={{ flex: 1 }} />
                  <span className="manual-score-labels">
                    {manualCalc.vis.map((k) => (
                      <span key={k}><span className="c-dot" style={{ background: COLORS[k] }} />{t.series[k]}: {manualCalc.comps[k]}</span>
                    ))}
                  </span>
                </div>
                <div className="score-bar">
                  {manualCalc.vis.map((k) => (
                    <i key={k} style={{ background: COLORS[k], width: `${manualCalc.comps[k] / manualCalc.vis.length}%` }} />
                  ))}
                </div>
              </section>
            )}

            <section className={"panel chart-panel" + hl("chart")}>
              <div className="chart-head">
                <h2>{fill(t.chartTitle, { n: DAYS })}</h2>
                <div className="layer-toggles">
                  {Object.keys(t.series).map((key) => (
                    <button key={key} className="toggle" aria-pressed={visible[key]}
                      onClick={() => setVisible((v) => ({ ...v, [key]: !v[key] }))}>
                      <span className="sw" style={{ background: COLORS[key] }} />{t.series[key]}
                    </button>
                  ))}
                  <button className="btn" onClick={() => setPopup("chart")}>{t.chartInfoBtn}</button>
                </div>
              </div>
              <MainChart dates={datesSliced} indexed={indexed} raw={series} rain={series.rain} visible={visible}
                rainLive={series.rainSourceKey === "live"} lang={lang}
                labels={{ series: t.series, rainStrip: t.rainStrip, rainWord: t.rainWord, rainSimSuffix: t.rainSimSuffix, scaleNote: t.scaleNote, today: t.today, rawWord: t.chartRawWord }} />
            </section>

            <section className="panel reading-box">
              <b>{t.readingTitle}</b>
              <ul>
                {t.reading[scenario].map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </section>

            <section className={"panel scrub-panel" + hl("scrub")}>
              <div className="scrub-row1">
                <b>{t.scrubTitle}</b>
                <span className="muted">{t.scrubHint}</span>
                <span className="scrub-date">{fmtLong(dates[scrubDay])}</span>
                {scrubDay < DAYS - 1 && <span className="badge badge--sim"><span className="dot" />{t.pastBadge}</span>}
              </div>
              <div className="scrub-row2">
                <button className="btn" onClick={() => { if (scrubDay >= DAYS - 1) setScrubDay(60); setScrubPlaying((p) => !p); }}>
                  {scrubPlaying ? t.tourPause : t.playDays}
                </button>
                <input type="range" min={29} max={DAYS - 1} value={scrubDay} className="scrub-input"
                  onChange={(e) => { setScrubPlaying(false); setScrubDay(+e.target.value); }}
                  aria-label={t.scrubTitle} />
                <button className="btn" onClick={() => { setScrubPlaying(false); setScrubDay(DAYS - 1); }}>{t.backToday}</button>
              </div>
            </section>

            <section className={"panel" + hl("lag")}>
              <div className="lag-grid">
                <LagBox
                  title={t.lag1Title} sub={t.lag1Sub}
                  scan={result.sScan} best={result.sBest} close={result.sClose}
                  fromLabel={t.lagFromSupply} toLabel={t.lagToWaste} onInfo={() => setPopup("lag")} t={t} />
                <LagBox
                  title={t.lag2Title} sub={t.lag2Sub}
                  scan={result.lScan} best={result.lBest}
                  close={result.lScan.filter((r) => r.r >= result.lBest.r - 0.08).map((r) => r.lag)}
                  fromLabel={t.lagFromWaste} toLabel={t.lagToLab} onInfo={() => setPopup("lag")} t={t} />
              </div>
              <div style={{ marginTop: 10 }}>
                <button className="btn" onClick={() => setPopup("proof")}>{t.proofBtn}</button>
                <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{fill(t.proofRange, {})} {Math.min(...result.sClose)}–{Math.max(...result.sClose)} {t.days}</span>
                {proof?.bestRun3 && <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{t.proofTriple} {fmtDay(datesSliced[proof.bestRun3.from])} – {fmtDay(datesSliced[proof.bestRun3.to])}</span>}
              </div>
            </section>
          </div>

          <div className="col-right">
            <section className={`panel verdict t${result.tier.level}${hl("verdict")}`}>
              <span className="badge" style={{ marginBottom: 4 }}>{fill(t.verdictBadge, { n: result.count, d: result.denom })}</span>
              <h2>{t[result.tier.labelKey]}</h2>
              <div className="score-line"><b>{result.score}</b><span>/100</span><span>{t.scoreNote}</span></div>
              <p className="lead">
                {t.lead}
                {result.rainLast7 > 12 && <> {t.leadRain}</>}
              </p>
              <ul className="check-list">
                {result.activeChecks.map((c) => (
                  <li key={c.key}>
                    <span className={`check-ic ${c.hi ? "yes" : "no"}`}>{c.hi ? "✓" : "–"}</span>
                    <span>
                      <span className="c-dot" style={{ background: COLORS[c.key] }} /><b>{t.series[c.key]}</b>
                      <span className="why">{fill(c.hi ? t.checkHi : t.checkNormal, { val: Math.round(c.val) })} · {c.pct}/100 {t.pctWord}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {result.denom < 3 && <div className="rule-note">{fill(t.missingLayer, { n: 3 - result.denom, a: result.denom, d: 3 })}</div>}
              <div className="rule-note">{t.ruleNote}</div>
              <div className="not-proven">
                <b>{t.ratTitle}</b>
                {rationale}
              </div>
              <div className="not-proven">
                <b>{t.notProvenTitle}</b>
                {t.notes[scenario]}
              </div>
              <div className="verdict-actions">
                <button className="btn" onClick={() => setPopup("events")}>{t.eventsBtn}</button>
                <button className="btn" onClick={() => setPopup("loo")}>{t.looBtn}</button>
                <button className="btn" onClick={() => setPopup("evidence")}>{t.evidenceBtn}</button>
                <button className="btn" onClick={() => setPopup("country")}>{t.countryBtn}</button>
              </div>
              <div className="verdict-actions">
                <button className="btn" onClick={exportJson}>{t.jsonBtn}</button>
                <button className="btn" onClick={resetAll}>{t.resetBtn}</button>
              </div>
            </section>

            <section className="panel events-panel">
              <h3 className="events-title">{t.eventsPanelTitle}</h3>
              <p className="muted" style={{ fontSize: 12, margin: "2px 0 8px" }}>{t.eventsPanelHint}</p>
              {eventsFull && eventsFull.gain != null && eventsFull.gain > 0
                ? <p className="gain-line"><b>{fill(t.gainText, { g: eventsFull.gain })}</b></p>
                : <p className="gain-line">{t.gainNone}</p>}
              <div className="event-list">
                {(eventsFull?.events || []).slice(0, 6).map((e, i) => (
                  <button key={i} className="event-row"
                    onClick={() => { setScrubDay(Math.max(29, e.day)); setScrubPlaying(false); }}>
                    <span className="event-code">{e.code}</span>
                    <span className="event-date">{fmtDay(dates[e.day])}</span>
                    <span className="event-label">{t.eventLabels[e.code]}</span>
                    <span className="event-score" style={{ color: e.score >= 70 ? "#b42318" : e.score >= 40 ? "#b45309" : "#68706a" }}>{e.score}</span>
                  </button>
                ))}
              </div>
              {(eventsFull?.events || []).length > 6 && (
                <button className="btn" style={{ marginTop: 8, width: "100%" }} onClick={() => setPopup("events")}>{t.eventsBtn}</button>
              )}
            </section>
          </div>
        </div>
       </>
      )}

      {/* ---------- Demo turu kartı ---------- */}
      {demoStep != null && steps[demoStep] && (
        <div className="tour-card" role="dialog" aria-label={t.demoBtn}>
          <div className="tour-top">
            <span className="tour-step">{fill(t.tourStep, { i: demoStep + 1 })}</span>
            <b>{steps[demoStep].title}</b>
            <span style={{ flex: 1 }} />
            <button className="btn" onClick={() => setDemoAuto((v) => !v)}>{demoAuto ? t.tourPause : t.tourPlay}</button>
            <button className="btn" onClick={finishDemo}>{t.tourEnd}</button>
          </div>
          <p>{steps[demoStep].body}</p>
          <div className="tour-nav">
            <button className="btn" disabled={demoStep === 0} onClick={() => goStep(demoStep - 1)}>{t.tourPrev}</button>
            <button className="btn btn--dark" onClick={() => goStep(demoStep + 1)}>
              {demoStep === steps.length - 1 ? t.tourEnd : t.tourNext}
            </button>
          </div>
        </div>
      )}

      {/* ---------- Pop-up'lar ---------- */}
      {popup === "chart" && (
        <Popup title={t.chartInfo.title} closeLabel={t.close} onClose={() => setPopup(null)}><ChartInfo t={t} /></Popup>
      )}
      {popup === "lag" && (
        <Popup title={t.lagInfo.title} closeLabel={t.close} onClose={() => setPopup(null)}>
          {t.lagInfo.paras.map((p, i) => <p key={i}>{p}</p>)}
        </Popup>
      )}
      {popup === "proof" && proof && (
        <Popup title={t.proofTitle} closeLabel={t.close} onClose={() => setPopup(null)}>
          <p>{t.proofRaw} <b>{proof.r0.toFixed(2)}</b> ({rWord(proof.r0)})</p>
          <p>{t.proofAligned} <b>{proof.rBest.toFixed(2)}</b> ({rWord(proof.rBest)})</p>
          <p>{t.proofLag} <b>{proof.lag} {t.days}</b></p>
          <p>{t.proofRange} <b>{Math.min(...proof.close)}–{Math.max(...proof.close)} {t.proofDays}</b></p>
          <p>{t.proofWindow} {proof.bestRun ? `${fmtDay(datesSliced[proof.bestRun.from])} – ${fmtDay(datesSliced[proof.bestRun.to])}` : "—"}</p>
          <p>{t.proofTriple} {proof.bestRun3 ? `${fmtDay(datesSliced[proof.bestRun3.from])} – ${fmtDay(datesSliced[proof.bestRun3.to])}` : "—"}</p>
          <p>{fill(t.proofSpread, { n: proof.spread })}</p>
          <p>{fill(t.proofOnsets, { d1: fmtDay(datesSliced[proof.d1]), d2: fmtDay(datesSliced[proof.d2]), d3: fmtDay(datesSliced[proof.d3]) })}</p>
          <p className="muted">{t.proofNote}</p>
        </Popup>
      )}
      {popup === "events" && (
        <Popup title={t.eventsTitle} closeLabel={t.close} onClose={() => setPopup(null)}>
          <p className="muted" style={{ marginTop: 0 }}>{t.eventsHint}</p>
          {eventsFull && eventsFull.gain != null && eventsFull.gain > 0
            ? <p><b>{fill(t.gainText, { g: eventsFull.gain })}</b></p>
            : <p>{t.gainNone}</p>}
          <div className="event-list">
            {(eventsFull?.events || []).map((e, i) => (
              <button key={i} className="event-row" onClick={() => { setScrubDay(Math.max(29, e.day)); setScrubPlaying(false); setPopup(null); }}>
                <span className="event-code">{e.code}</span>
                <span className="event-date">{fmtDay(dates[e.day])}</span>
                <span>{t.eventLabels[e.code]}</span>
              </button>
            ))}
          </div>
        </Popup>
      )}
      {popup === "loo" && (
        <Popup title={t.looTitle} closeLabel={t.close} onClose={() => setPopup(null)}>
          <p className="muted" style={{ marginTop: 0 }}>{t.looIntro}</p>
          <ul className="check-list">
            {result.checks.map((c) => (
              <li key={c.key}>
                <span className={`check-ic ${c.hi ? "yes" : "no"}`}>{c.hi ? "✓" : "–"}</span>
                <span><span className="c-dot" style={{ background: COLORS[c.key] }} /><b>{t.series[c.key]}:</b> <b>{c.pct}/100</b> {t.pctWord} — {c.hi ? t.looHi : t.looNormal}</span>
              </li>
            ))}
          </ul>
          <p style={{ marginTop: 12 }}><b>{fill(t.looCombined, { n: result.count })}</b></p>
        </Popup>
      )}
      {popup === "evidence" && (
        <Popup title={t.evidenceBtn} closeLabel={t.close} onClose={() => setPopup(null)}>
          <h3>{t.evWhyTitle}</h3>
          <ul>{t.evWhy.map((x, i) => <li key={i}>{x}</li>)}</ul>
          <h3>{t.evConfTitle}</h3>
          <ul>
            <li>{fill(t.evConfRain, { mm: result.rainLast7.toFixed(1) })}</li>
            {isSummer && <li>{t.evConfSummer}</li>}
            <li>{t.notes[scenario]}</li>
          </ul>
          <h3>{t.evCoverageTitle}</h3>
          <table className="src-table">
            <tbody>
              <tr><td>{t.covChem}</td><td>{coverage.chem}</td></tr>
              <tr><td>{t.covFlow}</td><td>{coverage.flow}</td></tr>
              <tr><td>{t.covQpcr}</td><td>{coverage.qpcr}</td></tr>
            </tbody>
          </table>
          <p className="muted">{t.ruleNote}</p>
        </Popup>
      )}
      {popup === "country" && (
        <Popup title={t.country.title} closeLabel={t.close} onClose={() => setPopup(null)}>
          <p className="muted" style={{ marginTop: 0 }}>{peers.live ? t.country.live : t.country.cached}</p>
          {peers.rows.map((r) => (
            <div className="peer-row" key={r.code}>
              <span>{t.peerNames[r.code] || r.country} <span style={{ color: "var(--muted)" }}>{r.year}</span></span>
              <span className="peer-bar-track"><span className="peer-bar" style={{ width: `${(r.value / maxPeer) * 100}%`, display: "block" }} /></span>
              <span className="peer-val">{r.value.toFixed(1)}</span>
            </div>
          ))}
          {!peers.turkeyPresent && (
            <div className="tr-gap">
              <b>{t.country.gapTitle}</b> {t.country.gapBody}
            </div>
          )}
          <p className="panel-src">{t.country.source}</p>
        </Popup>
      )}
      {toastMsg && (
        <div className="toast" role="status"><span className="tdot" />{toastMsg}</div>
      )}
    </div>
  );
}
