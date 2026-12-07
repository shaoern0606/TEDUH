"use client";
import Link from "next/link";
import { forwardRef, useEffect, useState } from "react";
import { AREAS, findArea } from "@/lib/areas";
import { authHeaders, newToken, TOKEN_KEY } from "@/lib/deviceToken";
import { t, type UiLang } from "@/lib/i18n";
import { getLiveCoords, writeAreaCoords, writeCachedCoords } from "@/lib/locationClient";
import { DEFAULT_PREFS, type Experience, type PrefLang, type Prefs } from "@/lib/prefs";
import { usePrefs } from "@/lib/usePrefs";
import { clearRestAt } from "@/lib/restAt";
import { AreaSearch } from "./AreaSearch";

export const VOICE_SPEED_KEY = "teduh.voiceSpeed";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buf = new ArrayBuffer(raw.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function subscribePush(lang: PrefLang): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) return false;
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return false;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!pub) return true;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(pub),
    });
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ subscription: sub.toJSON(), lang }),
    });
    return true;
  } catch {
    return false;
  }
}

/** Turns alerts off: unsubscribes this browser and removes the server copy. Always ends "off". */
export async function unsubscribePush(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => false);
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ endpoint }),
    }).catch(() => null);
  } catch { /* nothing to undo */ }
}

export const SettingsSheet = forwardRef<HTMLDialogElement, { onSaved?: () => void }>(function SettingsSheet({ onSaved }, ref) {
  const { prefs, updatePrefs } = usePrefs();
  const [draft, setDraft] = useState<Prefs>(prefs);
  const [speed, setSpeed] = useState<number>(1.0);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    setDraft(prefs);
    setGpsStatus(null);
    try {
      const s = Number(localStorage.getItem(VOICE_SPEED_KEY) ?? "1");
      if (s >= 0.8 && s <= 1.2) setSpeed(s);
    } catch { /* ignore */ }
  }, [prefs]);

  const lang: UiLang = draft.lang;
  const badShift = draft.shiftEnd <= draft.shiftStart;

  async function detectGps() {
    setGpsStatus(t("locatingGps", undefined, lang));
    const res = await getLiveCoords({ force: true });
    if (res.ok) {
      writeAreaCoords(null);
      setDraft((d) => ({ ...d, useGps: true, area: null }));
      setGpsStatus(t("gpsOk", undefined, lang));
    } else {
      setDraft((d) => ({ ...d, useGps: false }));
      setGpsStatus(t("gpsDenied", undefined, lang));
    }
  }

  async function handleSave() {
    if (badShift) {
      setStatus(t("shiftOrderError", undefined, lang));
      return;
    }
    if (!draft.useGps) writeCachedCoords(null);
    else writeAreaCoords(null);
    updatePrefs(draft);
    try { localStorage.setItem(VOICE_SPEED_KEY, String(speed)); } catch { /* ignore */ }
    await fetch("/api/user", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify(draft),
    }).catch(() => null);
    setStatus(t("saveSettings", undefined, lang));
    onSaved?.();
    if (ref && typeof ref !== "function" && ref.current) ref.current.close();
  }

  async function handleDelete() {
    await fetch("/api/user", { method: "DELETE", headers: authHeaders() }).catch(() => null);
    writeCachedCoords(null);
    writeAreaCoords(null);
    try {
      localStorage.removeItem("teduh.prefs");
      localStorage.removeItem("teduh.today");
      localStorage.removeItem("teduh.shift");
      clearRestAt();
      localStorage.removeItem("teduh.earnings");
      localStorage.setItem(TOKEN_KEY, newToken());
    } catch { /* ignore */ }
    updatePrefs(DEFAULT_PREFS);
    setConfirmDel(false);
    setStatus(t("deleteDone", undefined, lang));
    onSaved?.();
  }

  return (
    <dialog ref={ref} aria-label={t("settings", undefined, lang)} onClose={() => { setDraft(prefs); setGpsStatus(null); setConfirmDel(false); }} className="mt-auto mb-0 mx-auto max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[26px] bg-surface p-5 text-ink">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-bold">{t("settings", undefined, lang)}</h2>
        <form method="dialog"><button className="min-h-12 rounded-[14px] px-3 text-[15px] font-semibold text-ink2">{t("close", undefined, lang)}</button></form>
      </div>

      <div className="mt-3 space-y-4">
        <div>
          <label className="block text-[13px] font-semibold text-ink2">{t("langLabel", undefined, lang)}</label>
          <div className="mt-1 grid grid-cols-4 gap-1.5">
            {([["en", "EN"], ["ms", "BM"]] as const).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, lang: code }))}
                className={`min-h-12 rounded-[14px] border text-[14px] font-bold ${draft.lang === code ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="set-area" className="block text-[13px] font-semibold text-ink2">{t("areaLabel", undefined, lang)}</label>
          <button type="button" onClick={() => void detectGps()} className="min-h-12 w-full rounded-[14px] border border-teduh bg-teduh-soft px-3 text-[14px] font-bold text-teduh">
            {t("detectGpsBtn", undefined, lang)}
          </button>
          {gpsStatus && <p className="text-[12px] font-semibold text-teduh">{gpsStatus}</p>}
          <AreaSearch
            lang={lang}
            onSelect={(m) => {
              writeAreaCoords(m);
              writeCachedCoords(null);
              setDraft((d) => ({ ...d, area: m.name, useGps: false }));
              setGpsStatus(null);
            }}
          />
          <select
            id="set-area"
            value={draft.area ?? "Petaling Jaya"}
            onChange={(e) => {
              writeAreaCoords(null);
              writeCachedCoords(null);
              setDraft((d) => ({ ...d, area: e.target.value, useGps: false }));
              setGpsStatus(null);
            }}
            className="min-h-12 w-full rounded-[14px] border border-line bg-bg px-3 text-[15px]"
          >
            {draft.area && !findArea(draft.area) && <option value={draft.area}>{draft.area}</option>}
            {AREAS.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
          </select>
          <label className="flex min-h-12 items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              checked={draft.useGps}
              onChange={(e) => {
                if (e.target.checked) void detectGps();
                else setDraft((d) => ({ ...d, useGps: false }));
              }}
              className="h-5 w-5 accent-teduh"
            />
            {t("useGpsLabel", undefined, lang)}
          </label>
        </div>

        <div>
          <label className="block text-[13px] font-semibold text-ink2">{t("expLabel", undefined, lang)}</label>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {([["new", "expNew"], ["mid", "expMid"], ["exp", "expExp"]] as const).map(([v, k]) => (
              <button
                key={v}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, experience: v as Experience }))}
                className={`min-h-12 rounded-[14px] border px-2 text-[13px] font-semibold ${draft.experience === v ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg"}`}
              >
                {t(k, undefined, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="set-start" className="block text-[13px] font-semibold text-ink2">{t("shiftStartLabel", undefined, lang)}</label>
            <input id="set-start" type="time" value={draft.shiftStart} onChange={(e) => setDraft((d) => ({ ...d, shiftStart: e.target.value }))} className="mt-1 min-h-12 w-full rounded-[14px] border border-line bg-bg px-3 text-[15px]" />
          </div>
          <div>
            <label htmlFor="set-end" className="block text-[13px] font-semibold text-ink2">{t("shiftEndLabel", undefined, lang)}</label>
            <input id="set-end" type="time" value={draft.shiftEnd} onChange={(e) => setDraft((d) => ({ ...d, shiftEnd: e.target.value }))} className="mt-1 min-h-12 w-full rounded-[14px] border border-line bg-bg px-3 text-[15px]" />
          </div>
        </div>

        <div>
          <label className="block text-[13px] font-semibold text-ink2">{t("restLenLabel", undefined, lang)}</label>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {([15, 20, 30] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, restMin: m }))}
                className={`min-h-12 rounded-[14px] border text-[15px] font-bold ${draft.restMin === m ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg"}`}
              >
                {m} {t("minUnit", undefined, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[13px] font-semibold text-ink2">{t("voiceLabel", undefined, lang)}</label>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {(["female", "male"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, voice: v }))}
                  className={`min-h-12 rounded-[14px] border px-2 text-[13px] font-semibold ${draft.voice === v ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg"}`}
                >
                  {t(v === "female" ? "voiceFemale" : "voiceMale", undefined, lang)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="set-speed" className="block text-[13px] font-semibold text-ink2">{t("voiceSpeedLabel", undefined, lang)} ({speed.toFixed(1)}x)</label>
            <input id="set-speed" type="range" min={0.8} max={1.2} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="mt-4 w-full accent-teduh" />
          </div>
        </div>

        <button
          type="button"
          aria-pressed={draft.notify}
          onClick={async () => {
            if (draft.notify) {
              await unsubscribePush();
              setDraft((d) => ({ ...d, notify: false }));
              return;
            }
            const ok = await subscribePush(draft.lang);
            setDraft((d) => ({ ...d, notify: ok }));
          }}
          className={`min-h-12 w-full rounded-[14px] border px-3 text-[15px] font-semibold ${draft.notify ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg text-ink"}`}
        >
          {t("notifyLabel", undefined, lang)}: {draft.notify ? t("notifyOn", undefined, lang) : t("notifyOff", undefined, lang)}
        </button>

        <button type="button" disabled={badShift} onClick={() => void handleSave()} className="min-h-12 w-full rounded-[14px] bg-teduh text-[16px] font-bold text-white disabled:opacity-50">
          {t("saveSettings", undefined, lang)}
        </button>
        {badShift && <p role="alert" className="text-[13px] font-semibold text-[#C21F1F]">{t("shiftOrderError", undefined, lang)}</p>}

        {!confirmDel ? (
          <button type="button" onClick={() => setConfirmDel(true)} className="min-h-12 w-full rounded-[14px] border border-[#C21F1F] text-[15px] font-bold text-[#C21F1F]">
            {t("deleteMyData", undefined, lang)}
          </button>
        ) : (
          <div className="rounded-[14px] border border-[#C21F1F] bg-[#FDECEC] p-3">
            <p className="text-[14px] font-semibold text-[#A51A1A]">{t("deleteConfirm", undefined, lang)}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmDel(false)} className="min-h-12 rounded-[14px] border border-line bg-surface font-semibold">{t("back", undefined, lang)}</button>
              <button type="button" onClick={() => void handleDelete()} className="min-h-12 rounded-[14px] bg-[#C21F1F] font-bold text-white">{t("deleteMyData", undefined, lang)}</button>
            </div>
          </div>
        )}

        {status && <p role="status" className="text-center text-[13px] font-semibold text-teduh">{status}</p>}

        <div className="flex flex-wrap justify-between gap-2 pt-2 text-[14px] font-semibold text-teduh">
          <Link href="/privasi" className="underline">{t("privacyLink", undefined, lang)}</Link>
          <Link href="/mula" className="underline">{t("onboardingLink", undefined, lang)}</Link>
          <Link href="/ai" className="underline">{t("aiLink", undefined, lang)}</Link>
          <Link href="/how" className="underline">{lang === "ms" ? "Cara TEDUH berfungsi" : "How TEDUH works"}</Link>
        </div>
      </div>
    </dialog>
  );
});
