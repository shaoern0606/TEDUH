"use client";
import { forwardRef, useState } from "react";
import { t, type UiLang } from "@/lib/i18n";
import { usePrefs } from "@/lib/usePrefs";
import { SYMPTOMS, unwellResult, type Symptom, type UnwellResult } from "@/lib/unwell";
import { getLiveCoords } from "@/lib/locationClient";
import { PhoneIcon, PinIcon } from "./icons";

/**
 * "Saya rasa tak sihat" overlay. The tel:999 link is always the first painted and focusable element.
 * No AI here. Checklist answers stay in this component's memory only: never stored, never sent.
 */
function Call999({ inverted, lang }: { inverted?: boolean; lang: UiLang }) {
  return (
    <a href="tel:999" autoFocus className={`flex min-h-[88px] items-center gap-4 rounded-[20px] px-5 py-4 ${inverted ? "bg-surface text-[#A51A1A]" : "bg-[#A51A1A] text-white"}`}>
      <PhoneIcon size={36} />
      <span>
        <span className="block font-[family-name:var(--font-display)] text-[40px] leading-none">999</span>
        <span className="mt-1 block text-[16px] font-semibold">{t("call999Tap", undefined, lang)}</span>
        <span className="block text-[13px]">{t("call999Sub", undefined, lang)}</span>
      </span>
    </a>
  );
}

function areaName(lang: UiLang): string {
  try {
    const raw = localStorage.getItem("teduh.prefs");
    const area = raw ? (JSON.parse(raw) as { area?: unknown }).area : undefined;
    if (typeof area === "string" && area.trim()) return area.trim();
  } catch { /* blocked or malformed */ }
  return t("defaultArea", undefined, lang);
}

async function shareArea(lang: UiLang) {
  const text = t("shareLocationText", { area: areaName(lang) }, lang);
  if (typeof navigator !== "undefined" && navigator.share) {
    try { await navigator.share({ text }); } catch { /* cancelled */ }
  } else {
    window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  }
}

/**
 * Exact location, only when the rider taps it in an emergency. GPS is read once, sent only to the
 * contact the rider picks in their own share sheet / SMS app, and never stored or sent to TEDUH.
 */
async function shareExactLocation(lang: UiLang): Promise<"shared" | "no_gps"> {
  const gps = await getLiveCoords();
  if (!gps.ok) return "no_gps";
  const link = `https://maps.google.com/?q=${gps.lat.toFixed(5)},${gps.lon.toFixed(5)}`;
  const text = lang === "ms"
    ? `Saya rasa tak sihat kerana panas dan perlukan bantuan. Lokasi saya: ${link}`
    : `I feel unwell from the heat and need help. My location: ${link}`;
  if (typeof navigator !== "undefined" && navigator.share) {
    try { await navigator.share({ text }); } catch { /* cancelled */ }
  } else {
    window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  }
  return "shared";
}

export const UnwellOverlay = forwardRef<HTMLDialogElement>(function UnwellOverlay(_props, ref) {
  const { prefs } = usePrefs();
  const lang = prefs.lang;
  const [ticked, setTicked] = useState<Symptom[]>([]);
  const [result, setResult] = useState<UnwellResult | null>(null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const reset = () => { setTicked([]); setResult(null); setGpsMsg(null); };
  const toggle = (s: Symptom) => setTicked((xs) => (xs.includes(s) ? xs.filter((x) => x !== s) : [...xs, s]));
  const urgent = result?.kind === "urgent";

  return (
    <dialog ref={ref} aria-label={t("unwell", undefined, lang)} onClose={reset} className={`m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto p-0 ${urgent ? "bg-[#C21F1F] text-white" : "bg-bg text-ink"}`}>
      <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col gap-4 p-4">
        <Call999 inverted={urgent} lang={lang} />
        {result === null && (
          <>
            <h2 className="text-[20px] font-bold">{t("unwellAsk", undefined, lang)}</h2>
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">{t("unwellAsk", undefined, lang)}</legend>
              {SYMPTOMS.map((s) => (
                <label key={s} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border border-line bg-surface px-4 py-2 text-[16px]">
                  <input type="checkbox" checked={ticked.includes(s)} onChange={() => toggle(s)} className="h-6 w-6 shrink-0 accent-[#C21F1F]" />
                  {t(s, undefined, lang)}
                </label>
              ))}
            </fieldset>
            <button type="button" onClick={() => setResult(unwellResult(ticked))} className="min-h-14 w-full rounded-[14px] bg-teduh text-[17px] font-bold text-white">{t("unwellCheck", undefined, lang)}</button>
          </>
        )}
        {result?.kind === "urgent" && (
          <>
            <h2 className="text-[26px] font-bold leading-tight">{t(result.title, undefined, lang)}</h2>
            <p className="text-[17px] leading-snug">{t(result.body, undefined, lang)}</p>
            <h3 className="text-[17px] font-bold">{t("urgentWhile", undefined, lang)}</h3>
            <ol className="flex flex-col gap-2">
              {result.steps.map((k, i) => (
                <li key={k} className="flex gap-3 rounded-[14px] bg-white/15 px-4 py-3 text-[16px]">
                  <span className="font-[family-name:var(--font-display)] text-[20px] leading-none">{i + 1}</span>{t(k, undefined, lang)}
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={async () => {
                setGpsMsg(lang === "ms" ? "Mencari lokasi…" : "Finding your location…");
                const r = await shareExactLocation(lang);
                setGpsMsg(r === "shared" ? null : lang === "ms" ? "GPS tidak tersedia. Kongsi nama kawasan di bawah." : "GPS not available. Share your area name below.");
              }}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-white text-[17px] font-bold text-[#A51A1A]"
            >
              <PinIcon size={20} />{lang === "ms" ? "Hantar lokasi tepat kepada kawan" : "Send my exact location to a friend"}
            </button>
            {gpsMsg && <p role="status" className="text-[14px] font-semibold">{gpsMsg}</p>}
            <button type="button" onClick={() => void shareArea(lang)} className="min-h-14 w-full rounded-[14px] border-2 border-white text-[17px] font-bold">{lang === "ms" ? "Kongsi nama kawasan sahaja" : "Share area name only"}</button>
            <p className="text-[13px]">{lang === "ms" ? "TEDUH tidak menyimpan atau menghantar lokasi anda. Ia pergi terus kepada orang yang anda pilih." : "TEDUH never stores or receives your location here. It goes straight to the person you choose."}</p>
          </>
        )}
        {result?.kind === "rest" && <p className="rounded-[14px] bg-surface px-4 py-4 text-[17px] leading-snug">{t(result.body, undefined, lang)}</p>}
        <form method="dialog" className="mt-auto flex flex-col gap-2">
          {result !== null && <button type="button" onClick={reset} className={`min-h-12 w-full rounded-[14px] border text-[16px] font-semibold ${urgent ? "border-white" : "border-line bg-surface"}`}>{t("back", undefined, lang)}</button>}
          <button className={`min-h-12 w-full rounded-[14px] border text-[16px] font-semibold ${urgent ? "border-white" : "border-line bg-surface"}`}>{t("close", undefined, lang)}</button>
          <p className={`text-center text-[13px] ${urgent ? "" : "text-ink2"}`}>{t("unwellFooter", undefined, lang)}</p>
        </form>
      </div>
    </dialog>
  );
});
