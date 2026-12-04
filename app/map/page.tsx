"use client";
// /map — nearby rest spots: Leaflet + OSM tiles, verified (green) vs OSM (grey) pins,
// list view as an equal first-class toggle. Opened from the Today shade card / Tunggu HUD —
// deliberately not on the bottom nav.
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { authHeaders } from "@/lib/deviceToken";
import { t, type UiLang } from "@/lib/i18n";
import { getLiveCoords, readAreaCoords } from "@/lib/locationClient";
import type { TodayPayload } from "@/lib/today";
import { usePrefs } from "@/lib/usePrefs";

const TYPE_KEY: Record<string, string> = { petrol: "spotPetrol", convenience: "spotConv", surau: "spotSurau", food: "spotFood", other: "spotOther" };

export default function MapPage() {
  const { prefs, ready } = usePrefs();
  const lang: UiLang = prefs.lang;
  const [payload, setPayload] = useState<TodayPayload | null>(null);
  const [mode, setMode] = useState<"map" | "list">("list");
  const [err, setErr] = useState(false);
  const mapDiv = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRefs = useRef<Marker[]>([]);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      let c: { lat: number; lon: number } | null = null;
      const gps = await getLiveCoords();
      c = gps.ok ? { lat: gps.lat, lon: gps.lon } : readAreaCoords(prefs.area);
      const qs = new URLSearchParams();
      if (c) {
        qs.set("lat", c.lat.toFixed(3));
        qs.set("lon", c.lon.toFixed(3));
      } else if (prefs.area) {
        qs.set("area", prefs.area);
      }
      qs.set("lang", prefs.lang === "zh" || prefs.lang === "ta" ? "en" : prefs.lang);
      try {
        const res = await fetch(`/api/today?${qs.toString()}`, { cache: "no-store", headers: authHeaders() });
        if (!res.ok) throw new Error();
        setPayload((await res.json()) as TodayPayload);
      } catch {
        setErr(true);
      }
    })();
  }, [ready, prefs]);

  // dynamic import so Leaflet only loads on this page
  useEffect(() => {
    if (mode !== "map" || !mapDiv.current || mapRef.current) return;
    const sp = payload?.spot;
    if (!sp) return;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapDiv.current) return;
      const center: [number, number] = [sp.lat, sp.lon];
      const map = L.map(mapDiv.current).setView(center, 15);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors" }).addTo(map);
      const verified = sp.tier === "verified";
      const icon = L.divIcon({
        className: "",
        html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${verified ? "#0E6B4E" : "#8FA39B"};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.35)"></span>`,
      });
      markerRefs.current.push(L.marker([sp.lat, sp.lon], { icon }).addTo(map).bindPopup(`<b>${sp.name}</b><br>${verified ? "Verified shade spot" : "Map candidate — shade not checked"}`));
      mapRef.current = map;
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, payload]);

  const sp = payload?.spot ?? null;

  return (
    <main className="min-h-[calc(100dvh-64px)] space-y-3 px-3 pt-4 pb-28">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="font-[family-name:var(--font-display)] text-[24px] text-ink">{t("mapTitle", undefined, lang)}</h1>
        <div className="flex rounded-[14px] border border-line bg-surface p-1" role="tablist">
          {(["list", "map"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-10 rounded-[10px] px-3 text-[13px] font-bold ${mode === m ? "bg-teduh text-white" : "text-ink2"}`}
            >
              {t(m === "list" ? "mapListTab" : "mapMapTab", undefined, lang)}
            </button>
          ))}
        </div>
      </header>

      {err && <p className="rounded-[14px] bg-[#FEF6D8] px-3 py-2 text-[13px] font-semibold text-[#9A4B00]">{t("loadFailed", undefined, lang)}</p>}

      {!err && !sp && <p className="rounded-[14px] bg-surface px-3 py-3 text-[14px] text-ink2">{t("noForecast", undefined, lang)}</p>}

      {mode === "map" && sp && (
        <div className="relative overflow-hidden rounded-[18px] border border-line" style={{ height: "min(50dvh, 420px)" }}>
          <div ref={mapDiv} className="h-full w-full" />
        </div>
      )}

      {mode === "list" && sp && (
        <section className="rounded-[18px] bg-surface p-3.5">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: sp.tier === "verified" ? "#0E6B4E" : "#8FA39B" }} />
            <b className="text-[16px]">{sp.name}</b>
            <span className="ml-auto text-[13px] text-ink2">
              {sp.distanceM < 1000 ? t("distanceM", { n: Math.round(sp.distanceM) }, lang) : t("distanceKm", { n: (sp.distanceM / 1000).toFixed(1) }, lang)}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-ink2">
            {sp.tier === "verified" ? t("spotVerified", undefined, lang) : t("spotUnverified", undefined, lang)}
            <span> · {t((TYPE_KEY[sp.type] ?? "spotOther") as Parameters<typeof t>[0], undefined, lang)}</span>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={sp.waze} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-[14px] bg-teduh text-[15px] font-bold text-white">{t("waze", undefined, lang)}</a>
            <a href={sp.gmaps} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-[14px] border border-teduh bg-surface text-[15px] font-bold text-teduh">{t("gmaps", undefined, lang)}</a>
          </div>
          <p className="mt-3 text-[12px] leading-snug text-ink2">{t("mapLegend", undefined, lang)}</p>
        </section>
      )}
    </main>
  );
}
