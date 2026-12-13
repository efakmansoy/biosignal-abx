import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { STR } from "../lib/i18n.js";
import { EXTRA } from "../lib/strings2.js";

const TIER_COLORS = ["#6b726d", "#b45309", "#b42318", "#7a1f16"];

export default function MapView({ sites, selectedId, onSelect, lang, blinds = [], showBlind = false }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const markersRef = useRef(new Map());

  useEffect(() => {
    if (!mapRef.current) {
      const map = L.map(elRef.current, { scrollWheelZoom: true, attributionControl: true });
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: lang === "en"
          ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
          : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap katılımcıları</a>',
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      const bounds = L.latLngBounds(sites.map((s) => [s.lat, s.lon]));
      map.fitBounds(bounds.pad(0.06));
      setTimeout(() => map.invalidateSize(), 80);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markersRef.current.clear();
    for (const s of sites) {
      const selected = s.id === selectedId;
      const color = TIER_COLORS[Math.min(3, s.tier?.level ?? 0)];
      const scoreTxt = Number.isFinite(s.score) ? s.score : "";
      const html = `<span class="score-pin ${selected ? "score-pin--sel" : ""}" style="--pin:${color}"><b>${scoreTxt}</b></span>`;
      const icon = L.divIcon({ className: "", html, iconSize: [selected ? 32 : 27, selected ? 32 : 27], iconAnchor: [selected ? 16 : 13, selected ? 16 : 13] });
      const m = L.marker([s.lat, s.lon], { icon, title: s.name });
      m.on("click", () => onSelect(s.id));
      const t = { ...(STR[lang] || STR.tr), ...(EXTRA[lang] || EXTRA.tr) };
      m.bindPopup(
        `<strong>${s.name}</strong><br/><span style="color:#6b726d">${s.city || ""}</span><br/>` +
        `<span style="color:#6b726d">${t.mapPopupLabel}</span> <strong>${s.tier?.labelKey ? t[s.tier.labelKey] : "—"}</strong>`,
        { closeButton: false }
      );
      m.addTo(layer);
      markersRef.current.set(s.id, m);
    }
    if (showBlind) {
      const t = { ...(STR[lang] || STR.tr), ...(EXTRA[lang] || EXTRA.tr) };
      for (const b of blinds) {
        const icon = L.divIcon({
          className: "", iconSize: [18, 18], iconAnchor: [9, 9],
          html: '<span class="blind-pin"></span>',
        });
        const m = L.marker([b.lat, b.lon], { icon, title: b.typeKey });
        const det = t.blindDetails?.[b.typeKey] || {};
        m.bindPopup(
          `<strong>${b.code ? b.code + " · " : ""}${t.blindTypes[b.typeKey] || b.typeKey}</strong><br/>` +
          (det.risk ? `<span style="color:#6b726d">${det.risk}</span><br/>` : "") +
          (det.evidence ? `<span style="color:#6b726d">${det.evidence}</span><br/>` : "") +
          `<span style="color:#6b726d">${t.blindBody}</span><br/>` +
          `<span class="tag-sim">${t.sources.tagSim}</span>`,
          { closeButton: false }
        );
        m.addTo(layer);
      }
    }
  }, [sites, selectedId, onSelect, lang, blinds, showBlind]);

  useEffect(() => {
    const m = markersRef.current.get(selectedId);
    if (m && mapRef.current) {
      const ll = m.getLatLng();
      // Sadece görünür alan dışındaysa kaydır; ülke görünümünü bozma.
      if (!mapRef.current.getBounds().contains(ll)) mapRef.current.panTo(ll, { animate: true });
    }
  }, [selectedId]);

  return <div ref={elRef} className="map" aria-label={lang === "en" ? "Map of wastewater treatment plants in Türkiye" : "Türkiye atık su arıtma tesisleri haritası"} />;
}
