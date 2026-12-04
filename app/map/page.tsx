"use client";
// /map — nearby rest spots: Leaflet + OSM tiles, verified (green) vs OSM (grey) pins,
// list view as an equal first-class toggle. Opened from the Today shade card / Tunggu HUD —
// deliberately not on the bottom nav.
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { getLiveCoords, readAreaCoords } from "@/lib/locationClient";
import { t, type UiLang } from "@/lib/i18n";
import { usePrefs } from "@/lib/usePrefs";

type SpotPin = {
  name: string;
  lat: number;
  lon: number;
  distanceM: number;
  tier: "verified" | "osm";
  type: string;
  waze: string;
  gmaps: string;
};

const TYPE_KEY: Record<string, string> = { petrol: "spotPetrol", convenience: "spotConv", surau: "spotSurau", food: "spotFood", other: "spotOther" };

export default function MapPage() {
  const { prefs, ready } = usePrefs();
  const lang: UiLang = prefs.lang;
  const [spots, setSpots] = useState<SpotPin[] | null>(null);
  const [rider, setRider] = useState<{ lat: number; lon: number } | null>(null);
  const [mode, setMode] = useState<"map" | "list">("list");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [src, setSrc] = useState<string>("");
  const mapDiv = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRefs = useRef<Marker[]>([]);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      let c: { lat: number; lon: number } | null = null;
      const gps = await getLiveCoords();
      if (gps.ok) {
        c = { lat: gps.lat, lon: gps.lon };
        setSrc(`GPS ${c.lat.toFixed(3)},${c.lon.toFixed(3)}`);
      } else {
        c = readAreaCoords(prefs.area);
        if (c) {
          setSrc(`area ${prefs.area}`);
        } else {
          c = { lat: 3.1073, lon: 101.6067 };
          setSrc(`default PJ (gps: ${gps.reason})`);
        }
      }
      setRider(c);
      try {
        const res = await fetch(`/api/spots?lat=${c.lat.toFixed(4)}&lon=${c.lon.toFixed(4)}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const d = (await res.json()) as { spots: SpotPin[] };
        setSpots(d.spots);
        setSrc((s0) => `${s0} → ${d.spots.length} spots`);
        setErr(null);
      } catch {
        setErr("network");
      }
      setLoading(false);
    })();
  }, [ready, prefs]);

  // dynamic import so Leaflet only loads on this page
  useEffect(() => {
    if (mode !== "map" || !mapDiv.current || mapRef.current) return;
    if (!spots || spots.length === 0) return;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapDiv.current) return;
      const center: [number, number] = [spots[0].lat, spots[0].lon];
      const map = L.map(mapDiv.current).setView(center, 14);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors" }).addTo(map);
      for (const sp of spots) {
        const icon = L.divIcon({
          className: "",
          html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${sp.tier === "verified" ? "#0E6B4E" : "#8FA39B"};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.35)"></span>`,
        });
        markerRefs.current.push(
          L.marker([sp.lat, sp.lon], { icon })
            .addTo(map)
            .bindPopup(`<b>${sp.name}</b><br>${sp.tier === "verified" ? "Verified shade spot" : "Map candidate — shade not checked"}<br>${sp.distanceM} m`),
        );
      }
      if (rider) {
        const me = L.divIcon({ className: "", html: '<span style="display:block;width:14px;height:14px;border-radius:50%;background:#2563EB;border:2px solid white"></span>' });
        markerRefs.current.push(L.marker([rider.lat, rider.lon], { icon: me }).addTo(map).bindPopup("You"));
      }
      mapRef.current = map;
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, spots, rider]);

  const list = spots ?? [];

  return (
    <main className="min-h-[calc(100dvh-64px)] space-y-3 px-3 pt-4 pb-28">
      <p className="text-[11px] text-ink2" role="status">{loading ? t("loading", undefined, lang) + "…" : src}</p>
      <header className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link href="/" aria-label={t("back", undefined, lang)} className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-surface text-[18px] text-ink">←</Link>
          <h1 className="font-[family-name:var(--font-display)] text-[24px] text-ink">{t("mapTitle", undefined, lang)}</h1>
        </div>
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

      {loading && spots === null && (
        <p className="rounded-[14px] bg-surface px-3 py-3 text-[14px] text-ink2">{t("loading", undefined, lang)}…</p>
      )}

      {!loading && err === "network" && (
        <p className="rounded-[14px] bg-[#FEF6D8] px-3 py-2 text-[13px] font-semibold text-[#9A4B00]">
          {t("loadFailed", undefined, lang)}
        </p>
      )}

      {!loading && err !== "network" && spots !== null && list.length === 0 && (
        <p className="rounded-[14px] bg-surface px-3 py-3 text-[14px] text-ink2">
          {t("spotsEmpty", undefined, lang)}
        </p>
      )}

      {mode === "map" && !loading && list.length > 0 && (
        <div className="relative overflow-hidden rounded-[18px] border border-line" style={{ height: "min(50dvh, 420px)" }}>
          <div ref={mapDiv} className="h-full w-full" />
        </div>
      )}

      {mode === "list" && !loading && list.length > 0 && (
        <section className="space-y-2">
          {list.map((sp) => (
            <div key={`${sp.name}-${sp.lat}-${sp.lon}`} className="rounded-[18px] bg-surface p-3.5">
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
            </div>
          ))}
          <p className="px-1 text-[12px] leading-snug text-ink2">{t("mapLegend", undefined, lang)}</p>
        </section>
      )}
    </main>
  );
}
