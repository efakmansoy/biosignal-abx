import { useMemo, useState } from "react";

const W = 880, H = 252, M = { l: 38, r: 12, t: 10, b: 30 };
const COLORS = { supply: "#b45309", wastewater: "#0f766e", lab: "#5b4db5" };

export default function MainChart({ dates, indexed, raw, rain, visible, rainLive, lang, labels }) {
  const locale = lang === "en" ? "en-GB" : "tr-TR";
  const fmtDate = (d) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(d);
  const SERIES = ["supply", "wastewater", "lab"].map((key) => ({ key, label: labels.series[key], color: COLORS[key] }));
  const [hover, setHover] = useState(null);
  const iw = W - M.l - M.r, ih = H - M.t - M.b;
  const x = (i) => M.l + (i / (dates.length - 1)) * iw;
  const y = (v) => M.t + (1 - v / 100) * (ih - 26);
  const rainMax = Math.max(10, ...rain);

  const path = (arr) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

  const ticks = useMemo(() => {
    const t = [];
    for (let i = 0; i < dates.length; i += 15) t.push(i);
    return t;
  }, [dates]);

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - M.l) / iw) * (dates.length - 1));
    setHover(Math.max(0, Math.min(dates.length - 1, i)));
  }

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" onMouseMove={onMove} onMouseLeave={() => setHover(null)}
        role="img" aria-label={lang === "en" ? "Intake, wastewater trace and resistance gene time series" : "Alım, atık su izi ve direnç geni zaman serileri"}>
        {/* yatay ızgara */}
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={M.l} x2={W - M.r} y1={y(g)} y2={y(g)} className="grid-line" />
            <text x={M.l - 6} y={y(g) + 3} className="axis-text" textAnchor="end">{g}</text>
          </g>
        ))}
        {/* yağış şeritleri */}
        {rain.map((v, i) => (
          <rect key={i} x={x(i) - 2} y={y(0) - (v / rainMax) * 16} width={Math.max(1.6, iw / dates.length - 1.4)}
            height={(v / rainMax) * 16} className="rain-bar" />
        ))}
        {/* eksen tarihleri */}
        {ticks.map((i) => (
          <text key={i} x={x(i)} y={H - 10} className="axis-text" textAnchor="middle">{fmtDate(dates[i])}</text>
        ))}
        <text x={x(dates.length - 1)} y={H - 10} className="axis-text" textAnchor="end">{labels.today}</text>
        {/* seriler */}
        {SERIES.filter((s) => visible[s.key]).map((s) => (
          <path key={s.key} d={path(indexed[s.key])} fill="none" stroke={s.color} strokeWidth={2.1} strokeLinejoin="round" />
        ))}
        {/* görülen gün imleci (kaydırıcının ucu) */}
        <line x1={x(dates.length - 1)} x2={x(dates.length - 1)} y1={M.t} y2={y(0)} className="cursor-line" />
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={y(0)} className="hover-line" />
            {SERIES.filter((s) => visible[s.key]).map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(indexed[s.key][hover])} r={4} fill={s.color} stroke="#fff" strokeWidth={1.4} />
            ))}
          </g>
        )}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <strong>{fmtDate(dates[hover])}</strong>
          {SERIES.filter((s) => visible[s.key]).map((s) => (
            <div key={s.key}><span className="tip-dot" style={{ background: s.color }} />{s.label}: <b>{Math.round(indexed[s.key][hover])}</b><span className="tip-unit">/100{raw ? ` · ${labels.rawWord} ${Math.round(raw[s.key][hover])}` : ""}</span></div>
          ))}
          <div className="tip-rain">{labels.rainWord}: {rain[hover].toFixed(1)} mm {rainLive ? "" : labels.rainSimSuffix}</div>
        </div>
      )}
      <div className="chart-legend">
        {SERIES.map((s) => (
          <span key={s.key} className={visible[s.key] ? "" : "legend-off"}>
            <span className="lg-line" style={{ background: s.color }} />{s.label}
          </span>
        ))}
        <span><span className="lg-line" style={{ background: "#b9d2e6" }} />{labels.rainStrip}</span>
        <span className="chart-scale-note">{labels.scaleNote}</span>
      </div>
    </div>
  );
}
