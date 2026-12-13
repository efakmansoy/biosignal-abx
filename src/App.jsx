import { useEffect, useMemo, useRef, useState } from "react";
import MapView from "./components/MapView.jsx";
import MainChart from "./components/MainChart.jsx";
import { SITES } from "./data/sites.js";
import { SCENARIOS, DAYS, makeDates, generateSeries, toIndex, analyze, rollingEvents } from "./lib/sim.js";
import { fetchRain90, fetchConsumptionPeers, PEERS_FALLBACK, fetchOsmSites } from "./lib/api.js";
import { STR, fill } from "./lib/i18n.js";
import { EXTRA } from "./lib/strings2.js";

const COLORS = { supply: "#b45309", wastewater: "#0f766e", lab: "#5b4db5", rain: "#5b84a8" };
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
  const t = { ...STR[lang], ...EXTRA[lang] };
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
    localStorage.setItem("biosignal-state", JSON.stringify({ selectedId, scenario, visible, showBlind }));
  }, [selectedId, scenario, visible, showBlind]);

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
        if (!list.some((s) => s.id === selectedId)) setSelectedId(list[0].id);
      } else throw new Error("az");
    } catch {
      setOsmMsg({ key: "fail" });
    }
  };

  const rainOverride = rainCache[site?.id] || null;
  const seriesFull = useMemo(() => (site ? generateSeries(site, scenario, rainOverride) : null), [site, scenario, rainOverride]);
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
  const result = useMemo(() => (series ? analyze(series) : null), [series]);
  const eventsFull = useMemo(() => (seriesFull ? rollingEvents(seriesFull) : null), [seriesFull]);

  const mapSites = useMemo(() => sites.map((s) => {
    const full = generateSeries(s, scenario, rainCache[s.id] || null);
    return { ...s, tier: analyze(sliceSeries(full, scrubDay)).tier };
  }), [sites, scenario, rainCache, scrubDay]);

  const blinds = useMemo(() => {
    const byId = new Map([...SITES, ...sites].map((s) => [s.id, s]));
    return BLIND_DEFS.filter((b) => byId.has(b.siteId)).map((b) => {
      const s = byId.get(b.siteId);
      return { ...b, lat: s.lat + b.dLat, lon: s.lon + b.dLon };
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
    let bestRun = null, cur = null;
    for (let i = 0; i < datesSliced.length; i++) {
      const both = indexed.supply[i] > 65 && indexed.wastewater[i] > 65;
      if (both) { if (!cur) cur = { from: i, to: i }; else cur.to = i; }
      else { if (cur && (!bestRun || cur.to - cur.from > bestRun.to - bestRun.from)) bestRun = cur; cur = null; }
    }
    if (cur && (!bestRun || cur.to - cur.from > bestRun.to - bestRun.from)) bestRun = cur;
    return { r0, rBest: result.sBest.r, lag: result.sBest.lag, close: result.sClose, d1, d2, d3, bestRun };
  }, [series, result, indexed, datesSliced]);
  function indexedData(x) { return x && x.supply; }
  const rWord = (r) => r < 0.3 ? t.rWeak : r < 0.6 ? t.rMid : t.rStrong;

  const coverage = site ? {
    chem: t.covSimWeekly,
    flow: site.id % 3 === 0 ? t.covFlowNo : t.covFlowYes,
    qpcr: t.covSimDelayed,
  } : null;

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
      exportedAt: new Date().toISOString(), site: site.name, scenario, scrubDay,
      date: dates[scrubDay]?.toISOString(), tier: result.tier.level, count: result.count,
      checks: result.checks.map((c) => ({ key: c.key, high: c.hi, last7: c.val })),
      lagSupplyToWastewater: { bestLagDays: result.sBest.lag, r: result.sBest.r },
      events: eventsFull?.events || [],
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `biosignal-${site.id}-${scenario}.json`; a.click();
    URL.revokeObjectURL(url);
  };
  const resetAll = () => {
    localStorage.removeItem("biosignal-state");
    setSelectedId(191095491); setScenario("supply");
    setVisible({ supply: true, wastewater: true, lab: true });
    setShowBlind(false); setScrubDay(DAYS - 1); setPopup(null); setDemoStep(null);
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
        <div className="shell">
          <div className="col-left">
            <section className={"panel map-panel" + hl("map")}>
              <div className="map-head">
                <h2>{t.mapTitle}</h2>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn" aria-pressed={showBlind} onClick={() => setShowBlind((v) => !v)}>{t.blindToggle}</button>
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
                  <button key={s.id} className="seg" aria-pressed={scenario === s.id} onClick={() => setScenario(s.id)}>{t.scenarios[s.id].label}</button>
                ))}
              </div>
              <p className="scenario-desc">{t.scenarios[scenario].desc} <span className="muted">{t.simNote}</span></p>
            </section>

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
              <MainChart dates={datesSliced} indexed={indexed} rain={series.rain} visible={visible}
                rainLive={series.rainSourceKey === "live"} lang={lang}
                labels={{ series: t.series, rainStrip: t.rainStrip, rainWord: t.rainWord, rainSimSuffix: t.rainSimSuffix, scaleNote: t.scaleNote, today: t.today }} />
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
              </div>
            </section>
          </div>

          <div className="col-right">
            <section className={`panel verdict t${result.tier.level}${hl("verdict")}`}>
              <span className="badge" style={{ marginBottom: 4 }}>{fill(t.verdictBadge, { n: result.count })}</span>
              <h2>{t[result.tier.labelKey]}</h2>
              <p className="lead">
                {t.lead}
                {result.rainLast7 > 12 && <> {t.leadRain}</>}
              </p>
              <ul className="check-list">
                {result.checks.map((c) => (
                  <li key={c.key}>
                    <span className={`check-ic ${c.hi ? "yes" : "no"}`}>{c.hi ? "✓" : "–"}</span>
                    <span>
                      <span className="c-dot" style={{ background: COLORS[c.key] }} /><b>{t.series[c.key]}</b>
                      <span className="why">{fill(c.hi ? t.checkHi : t.checkNormal, { val: Math.round(c.val) })}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="rule-note">{t.ruleNote}</div>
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
          </div>
        </div>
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
                <span><span className="c-dot" style={{ background: COLORS[c.key] }} /><b>{t.series[c.key]}:</b> {c.hi ? t.looHi : t.looNormal}</span>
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
    </div>
  );
}
