"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AREAS } from "@/lib/areas";
import { authHeaders, getOrCreateToken } from "@/lib/deviceToken";
import { t, type UiLang } from "@/lib/i18n";
import { getLiveCoords, writeAreaCoords, writeCachedCoords } from "@/lib/locationClient";
import { DEFAULT_PREFS, type Experience, type Prefs } from "@/lib/prefs";
import { usePrefs } from "@/lib/usePrefs";
import { AreaSearch } from "@/components/AreaSearch";
import { subscribePush } from "@/components/SettingsSheet";
import { AwningIcon } from "@/components/icons";

export default function OnboardingPage() {
  const router = useRouter();
  const { updatePrefs } = usePrefs();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<Prefs>({ ...DEFAULT_PREFS, area: "Petaling Jaya" });
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lang: UiLang = draft.lang;
  // Bad shift blocks navigation from step 3 AND from finishing — night shifts are unsupported
  // (the planner needs end > start same day); say so instead of silently resetting to defaults.
  const badShift = draft.shiftEnd <= draft.shiftStart;
  const showShiftError = badShift && step >= 3;

  async function finish(nextPrefs: Prefs = draft) {
    const safePrefs = nextPrefs.shiftEnd > nextPrefs.shiftStart ? nextPrefs : { ...nextPrefs, shiftStart: DEFAULT_PREFS.shiftStart, shiftEnd: DEFAULT_PREFS.shiftEnd };
    setBusy(true);
    getOrCreateToken();
    updatePrefs(safePrefs);
    const headers = { "Content-Type": "application/json", ...authHeaders() };
    await Promise.all([
      fetch("/api/device", { method: "POST", headers, body: JSON.stringify({ lang: safePrefs.lang }) }).catch(() => null),
      fetch("/api/user", { method: "POST", headers, body: JSON.stringify(safePrefs) }).catch(() => null),
    ]);
    router.push("/");
  }

  async function requestGps() {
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

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-4 py-6">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-teduh">
          <AwningIcon size={28} />
          <span className="font-[family-name:var(--font-display)] text-[22px]">TEDUH</span>
        </span>
        <span className="rounded-full bg-teduh-soft px-3 py-1 text-[13px] font-bold text-teduh">{step} / 4</span>
      </header>

      <div className="mt-6 flex-1 rounded-[22px] bg-surface p-5">
        {step === 1 && (
          <section className="space-y-3">
            <h1 className="font-[family-name:var(--font-display)] text-[26px]">{t("langLabel", undefined, lang)}</h1>
            <div className="grid grid-cols-1 gap-2.5">
              {([
                ["en", "English"],
                ["ms", "Bahasa Melayu"],
              ] as const).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, lang: code }))}
                  className={`min-h-14 rounded-[16px] border px-4 text-left text-[17px] font-bold ${draft.lang === code ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {showShiftError && <p role="alert" className="text-[13px] font-semibold text-[#C21F1F]">{t("shiftOrderError", undefined, lang)}</p>}
          </section>
        )}

        {step === 2 && (
          <section className="space-y-3">
            <h1 className="font-[family-name:var(--font-display)] text-[24px]">{t("areaLabel", undefined, lang)}</h1>
            <button type="button" onClick={() => void requestGps()} className="min-h-14 w-full rounded-[16px] bg-teduh text-[16px] font-bold text-white">
              {t("useGpsLabel", undefined, lang)}
            </button>
            {gpsStatus && <p className="text-[13px] font-semibold text-teduh">{gpsStatus}</p>}
            <p className="text-[13px] font-semibold text-ink2">{t("orPickArea", undefined, lang)}</p>
            <AreaSearch
              lang={lang}
              onSelect={(m) => {
                writeAreaCoords(m);
                writeCachedCoords(null);
                setDraft((d) => ({ ...d, area: m.name, useGps: false }));
                setGpsStatus(null);
              }}
            />
            {draft.area && !draft.useGps && (
              <p className="text-[13px] font-semibold text-teduh">{draft.area}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              {AREAS.slice(0, 12).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    writeAreaCoords(null);
                    writeCachedCoords(null);
                    setDraft((d) => ({ ...d, area: a.name, useGps: false }));
                    setGpsStatus(null);
                  }}
                  className={`min-h-12 rounded-[14px] border px-3 text-[14px] font-semibold ${draft.area === a.name && !draft.useGps ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg"}`}
                >
                  {a.name}
                </button>
              ))}
            </div>
            {showShiftError && <p role="alert" className="text-[13px] font-semibold text-[#C21F1F]">{t("shiftOrderError", undefined, lang)}</p>}
          </section>
        )}

        {step === 3 && (
          <section className="space-y-4">
            <h1 className="font-[family-name:var(--font-display)] text-[24px]">{t("expLabel", undefined, lang)}</h1>
            <div className="grid grid-cols-3 gap-2">
              {([["new", "expNew"], ["mid", "expMid"], ["exp", "expExp"]] as const).map(([v, k]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, experience: v as Experience }))}
                  className={`min-h-14 rounded-[14px] border px-2 text-[13px] font-bold ${draft.experience === v ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-bg"}`}
                >
                  {t(k, undefined, lang)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="onb-start" className="block text-[13px] font-semibold text-ink2">{t("shiftStartLabel", undefined, lang)}</label>
                <input id="onb-start" type="time" value={draft.shiftStart} onChange={(e) => setDraft((d) => ({ ...d, shiftStart: e.target.value }))} className="mt-1 min-h-12 w-full rounded-[14px] border border-line bg-bg px-3" />
              </div>
              <div>
                <label htmlFor="onb-end" className="block text-[13px] font-semibold text-ink2">{t("shiftEndLabel", undefined, lang)}</label>
                <input id="onb-end" type="time" value={draft.shiftEnd} onChange={(e) => setDraft((d) => ({ ...d, shiftEnd: e.target.value }))} className="mt-1 min-h-12 w-full rounded-[14px] border border-line bg-bg px-3" />
              </div>
            </div>

            <div>
              <p className="text-[13px] font-semibold text-ink2">{t("restLenLabel", undefined, lang)}</p>
              <div className="mt-1 grid grid-cols-3 gap-2">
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
            {showShiftError && <p role="alert" className="text-[13px] font-semibold text-[#C21F1F]">{t("shiftOrderError", undefined, lang)}</p>}
          </section>
        )}

        {step === 4 && (
          <section className="space-y-4">
            <h1 className="font-[family-name:var(--font-display)] text-[24px]">{t("notifyLabel", undefined, lang)}</h1>
            <p className="text-[15px] leading-snug text-ink2">{t("notifyDesc", undefined, lang)}</p>
            {/* Set expectations before asking: riders allow alerts they trust not to spam them. */}
            <ul className="space-y-1.5 rounded-[14px] bg-surface p-3 text-[14px] leading-snug">
              {(lang === "ms"
                ? ["Satu peringatan bila syif anda bermula.", "Bila panas naik ke Bahaya, dan sebelum masa rehat terbaik: masa, kos RM, tempat teduh.", "Paling banyak 6 amaran satu syif. Tiada lagi suruh rehat selepas anda rehat.", "Boleh tutup bila-bila masa dalam Tetapan."]
                : ["One reminder when your shift starts.", "When heat rises to Danger, and before your best rest: the time, the RM cost, the nearest shade.", "At most 6 alerts a shift. No more rest nudges once you've rested.", "Turn them off any time in Settings."]
              ).map((line) => (
                <li key={line} className="flex gap-2"><span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-teduh" />{line}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={async () => {
                const ok = await subscribePush(draft.lang);
                setDraft((d) => ({ ...d, notify: ok }));
              }}
              className="min-h-14 w-full rounded-[16px] bg-teduh text-[16px] font-bold text-white"
            >
              {draft.notify ? t("notifyAllowed", undefined, lang) : t("notifyAllowBtn", undefined, lang)}
            </button>
            <div className="rounded-[14px] bg-bg p-3 text-[13px] text-ink2">
              <p className="font-bold text-ink">{t("batteryTipTitle", undefined, lang)}</p>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                <li>{t("batteryTipAndroid", undefined, lang)}</li>
                <li>{t("batteryTipIos", undefined, lang)}</li>
              </ul>
            </div>
            {showShiftError && <p role="alert" className="text-[13px] font-semibold text-[#C21F1F]">{t("shiftOrderError", undefined, lang)}</p>}
          </section>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => void finish()} className="min-h-12 rounded-[14px] border border-line bg-surface font-semibold text-ink2">
          {t("skip", undefined, lang)}
        </button>
        {step < 4 ? (
          <button type="button" disabled={badShift} onClick={() => setStep((s) => s + 1)} className="min-h-12 rounded-[14px] bg-teduh font-bold text-white disabled:opacity-50">
            {t("next", undefined, lang)}
          </button>
        ) : (
          <button type="button" disabled={busy || badShift} onClick={() => void finish()} className="min-h-12 rounded-[14px] bg-teduh font-bold text-white disabled:opacity-50">
            {t("finish", undefined, lang)}
          </button>
        )}
      </div>
    </main>
  );
}
