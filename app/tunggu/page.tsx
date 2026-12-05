"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { authHeaders } from "@/lib/deviceToken";
import { t } from "@/lib/i18n";
import { getLiveCoords, readAreaCoords, type LatLon } from "@/lib/locationClient";
import type { TodayPayload } from "@/lib/today";
import { todayUrl } from "@/lib/todayView";
import { usePrefs } from "@/lib/usePrefs";
import { endRest, readRestAtToday, restInProgressMin, startRest } from "@/lib/restAt";
import { HoldToTalk } from "@/components/HoldToTalk";
import { HudStrip } from "@/components/HudStrip";
import { VOICE_SPEED_KEY } from "@/components/SettingsSheet";
import { UnwellOverlay } from "@/components/UnwellOverlay";
import { DEMO_LOCATION } from "@/lib/demo";

const MUTE_KEY = "teduh.mute";
const DEMO_VOICE_SAMPLES = [
  { id: "rest" },
  { id: "heat" },
  { id: "spot" },
] as const;

const DEMO_VOICE_COPY = {
  rest: { title: "demoVoiceRest", prompt: "demoVoiceRestPrompt" },
  heat: { title: "demoVoiceHeat", prompt: "demoVoiceHeatPrompt" },
  spot: { title: "demoVoiceSpot", prompt: "demoVoiceSpotPrompt" },
} as const;

export default function TungguPage() {
  const { prefs, ready } = usePrefs();
  const lang = prefs.lang;
  const [today, setToday] = useState<TodayPayload | null>(null);
  const [mute, setMute] = useState(false);
  const [busy, setBusy] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [transcript, setTranscript] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [lastAudio, setLastAudio] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const coordsRef = useRef<LatLon | null>(null);
  const audioUnlocked = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const unwellRef = useRef<HTMLDialogElement>(null);
  const alertedRef = useRef<string | null>(null);
  const demoRestStartedAt = useRef<number | null>(null);

  useEffect(() => {
    try {
      setMute(localStorage.getItem(MUTE_KEY) === "1");
    } catch { /* ignore */ }
  }, []);

  const fetchToday = useCallback(async () => {
    let resolvedCoords: LatLon | null = null;
    if (prefs.demoMode) {
      resolvedCoords = { lat: DEMO_LOCATION.lat, lon: DEMO_LOCATION.lon };
    } else if (prefs.useGps || !prefs.area) {
      const gps = await getLiveCoords();
      resolvedCoords = gps.ok ? { lat: gps.lat, lon: gps.lon } : readAreaCoords(prefs.area);
    } else {
      resolvedCoords = readAreaCoords(prefs.area);
    }
    coordsRef.current = resolvedCoords;
    let activeFrom: string | null = null;
    let restedAt: string | null = null;
    let restedMin: number | null = null;
    try {
      activeFrom = prefs.demoMode ? null : localStorage.getItem("teduh.shift");
      const rest = prefs.demoMode ? null : readRestAtToday();
      restedAt = rest?.startHM ?? null;
      restedMin = rest?.minutes ?? null;
    } catch { /* ignore */ }
    try {
      const scenario = prefs.demoMode ? (prefs.scenario ?? "noon") : null;
      const effectivePrefs = prefs.demoMode
        ? { ...prefs, area: DEMO_LOCATION.label, useGps: false, experience: scenario === "extreme" ? "new" as const : "mid" as const, ...(scenario === "night" ? { shiftStart: "20:00", shiftEnd: "02:00" } : {}) }
        : prefs;
      const res = await fetch(todayUrl({ coords: resolvedCoords, simulate: prefs.demoMode, prefs: effectivePrefs, activeFrom, restedAt, restedMin, scenario }), { cache: "no-store", headers: authHeaders() });
      if (!res.ok) return;
      const p = (await res.json()) as TodayPayload;
      setToday(p);

      // Proactive template alert when risk is high/very_high or <= 5 min before rest.
      const sig = `${p.risk.level}-${p.plan?.restStart ?? ""}`;
      if (alertedRef.current !== sig && (p.risk.level === "high" || p.risk.level === "very_high" || (p.plan && p.plan.minutesUntil <= 5))) {
        alertedRef.current = sig;
        setToast(p.alertLine.text);
      }
    } catch { /* offline */ }
  }, [prefs]);

  useEffect(() => {
    if (!ready) return;
    void fetchToday();
    const id = setInterval(() => void fetchToday(), 5 * 60_000);
    return () => clearInterval(id);
  }, [fetchToday, ready]);

  function unlockAudio() {
    if (audioUnlocked.current || typeof window === "undefined") return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        void ctx.resume();
      }
      audioUnlocked.current = true;
    } catch { /* ignore */ }
  }

  function playBase64Mp3(b64: string) {
    if (mute) return;
    try {
      const prev = audioRef.current;
      if (prev) {
        prev.pause();
        prev.src = ""; // release the previous base64 payload instead of accumulating instances
      }
      const audio = new Audio(`data:audio/mp3;base64,${b64}`);
      audioRef.current = audio;
      void audio.play().catch(() => null);
    } catch { /* ignore */ }
  }

  function toggleMute() {
    const next = !mute;
    setMute(next);
    if (next) audioRef.current?.pause();
    try { localStorage.setItem(MUTE_KEY, next ? "1" : "0"); } catch { /* ignore */ }
  }

  // Rest state is read AFTER mount: localStorage isn't available during SSR, so reading it
  // during render caused a hydration mismatch (server "Rested" vs client "End rest · 8m").
  const [resting, setResting] = useState(false);
  const [restMinShown, setRestMinShown] = useState(0);
  useEffect(() => {
    setResting(prefs.demoMode ? false : restInProgressMin() !== null);
    demoRestStartedAt.current = null;
  }, [prefs.demoMode]);
  // keep the visible minute counter ticking while a rest is in progress
  useEffect(() => {
    if (!resting) return;
    const id = setInterval(() => {
      const mins = prefs.demoMode
        ? (demoRestStartedAt.current === null ? 0 : Math.floor((Date.now() - demoRestStartedAt.current) / 60_000))
        : (restInProgressMin() ?? 0);
      setRestMinShown(mins);
    }, 5_000);
    return () => clearInterval(id);
  }, [prefs.demoMode, resting]);

  /** Toggle: start a rest session, or end it and credit the actual minutes. */
  function toggleRest(): number | null {
    if (resting) {
      const mins = endRest();
      setResting(false);
      return mins; // null = accidental tap (<1 min): session discarded
    }
    startRest();
    setResting(true);
    setRestMinShown(0);
    return -1; // just started
  }

  async function submitVoice(input: { blob?: Blob; text?: string }) {
    unlockAudio();
    setBusy(true);
    setToast(null);
    try {
      let speed = 1.0;
      try { speed = Number(localStorage.getItem(VOICE_SPEED_KEY) ?? "1") || 1; } catch { /* ignore */ }
      const fd = new FormData();
      if (input.blob) {
        const ext = input.blob.type.includes("mp4") ? "q.mp4" : "q.webm";
        fd.append("audio", input.blob, ext);
      } else if (input.text) {
        fd.append("text", input.text);
      }
      fd.append("lang", lang);
      fd.append("voice", prefs.voice === "male" ? "voice_2" : "voice_1");
      fd.append("speed", String(speed));
      fd.append("mute", mute ? "1" : "0");
      fd.append("start", prefs.shiftStart);
      fd.append("end", prefs.shiftEnd);
      fd.append("rest", String(prefs.restMin));
      if (coordsRef.current) {
        fd.append("lat", coordsRef.current.lat.toFixed(3));
        fd.append("lon", coordsRef.current.lon.toFixed(3));
      } else if (prefs.area) {
        fd.append("area", prefs.area);
      }
      if (prefs.experience === "new") fd.append("exp", "new");

      const res = await fetch("/api/voice/ask", { method: "POST", headers: authHeaders(), body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        if (data?.error === "empty_transcript") setToast(t("emptyTranscript", undefined, lang));
        else if (data?.error === "audio_too_large") setToast(t("audioTooLarge", undefined, lang));
        else setToast(t("loadFailed", undefined, lang));
        return;
      }
      setTranscript(data.transcript ?? input.text ?? "");
      setReplyText(data.replyText ?? "");
      setLastAudio(data.audioBase64 ?? null);
      if (data.logged === "rest") { if (!resting) startRest(); }
      if (data.audioBase64 && !mute) playBase64Mp3(data.audioBase64);
      if (data.openUnwell) unwellRef.current?.showModal();
    } finally {
      setBusy(false);
    }
  }

  function playDemoVoiceSample(id: (typeof DEMO_VOICE_SAMPLES)[number]["id"]) {
    const sample = DEMO_VOICE_COPY[id];
    const prompt = t(sample.prompt, undefined, lang);
    const heatLevel = lang === "en" ? (today?.risk.label?.en ?? "high") : lang === "zh" ? "高" : lang === "ta" ? "அதிகம்" : (today?.risk.label?.ms ?? "tinggi");
    const temp = today?.risk.hiC == null ? "" : lang === "en" ? `, feels like ${today.risk.hiC}°C` : lang === "zh" ? `，体感 ${today.risk.hiC}°C` : lang === "ta" ? `, ${today.risk.hiC}°C போல உணரப்படுகிறது` : `, terasa ${today.risk.hiC}°C`;
    const answer = id === "rest"
      ? t("demoVoiceRestReply", { time: today?.plan?.restStart ?? "14:00" }, lang)
      : id === "heat"
        ? t("demoVoiceHeatReply", { level: heatLevel, temp }, lang)
        : t("demoVoiceSpotReply", { spot: today?.spot?.name ?? t("spotPetrol", undefined, lang) }, lang);
    setTranscript(prompt);
    setReplyText(answer);
    setLastAudio(null);
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
    window.speechSynthesis.cancel();
    const voiceLocale = lang === "en" ? "en-MY" : lang === "zh" ? "zh-CN" : lang === "ta" ? "ta-IN" : "ms-MY";
    const promptAudio = new SpeechSynthesisUtterance(prompt);
    promptAudio.lang = voiceLocale;
    promptAudio.onend = () => {
      const replyAudio = new SpeechSynthesisUtterance(answer);
      replyAudio.lang = voiceLocale;
      window.speechSynthesis.speak(replyAudio);
    };
    window.speechSynthesis.speak(promptAudio);
  }

  async function quickLog(type: "rest") {
    if (prefs.demoMode) {
      if (resting) {
        const mins = demoRestStartedAt.current === null ? 0 : Math.max(1, Math.floor((Date.now() - demoRestStartedAt.current) / 60_000));
        demoRestStartedAt.current = null;
        setResting(false);
        setRestMinShown(0);
        setToast(t("demoRestEnded", { n: mins }, lang));
      } else {
        demoRestStartedAt.current = Date.now();
        setResting(true);
        setRestMinShown(0);
        setToast(t("demoRestStarted", undefined, lang));
      }
      return;
    }
    unlockAudio();
    // Rest presses set their own specific toast below (started / too-short / credited);
    // the generic loggedRest must not overwrite them.
    let skipGenericToast = false;
    if (type === "rest") {
      const result = toggleRest();
      if (result === -1) {
        setToast(t("restStarted", undefined, lang));
        skipGenericToast = true;
      } else if (result === null) {
        setToast(t("restTooShort", undefined, lang));
        skipGenericToast = true;
      } else {
        setToast(t("restCredited", { n: result, pct: Math.min(result * 3, 100) }, lang));
        skipGenericToast = true;
      }
      void fetchToday();
    }
    await fetch("/api/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ type, level: today?.risk.level, hiC: today?.risk.hiC }),
    }).catch(() => null);
    if (!skipGenericToast) setToast(t("loggedRest", undefined, lang));
  }

  const quickChips = [t("qChipRest", undefined, lang), t("qChipHeat", undefined, lang), t("qChipSpot", undefined, lang)];

  return (
    <main className="min-h-[calc(100dvh-136px)] space-y-3 bg-mode px-3 pt-4 pb-4 text-white">
      <header className="space-y-1">
        <h1 className="font-[family-name:var(--font-display)] text-[23px] font-bold">{t("waitPageTitle", undefined, lang)}</h1>
        <p className="text-[13px] leading-snug text-white/80">{t("waitSoon", undefined, lang)}</p>
      </header>
      <HudStrip p={today} lang={lang} />

      {toast && (
        <p role="status" className="rounded-[14px] bg-[#FEF6D8] px-3 py-2 text-[14px] font-semibold text-[#0F2A23]">
          {toast}
        </p>
      )}

      {lang === "ta" && (
        <p className="rounded-[14px] bg-white/15 px-3 py-2 text-[14px] font-semibold">
          {t("tamilTextNotice", undefined, lang)}
        </p>
      )}

      {prefs.demoMode && <p role="status" className="rounded-[14px] bg-white/15 px-3 py-2 text-[13px] font-semibold">{t("demoVoiceHint", undefined, lang)}</p>}

      {lang !== "ta" && !prefs.demoMode && (
        <HoldToTalk
          disabled={busy}
          lang={lang}
          onFirstInteract={unlockAudio}
          onRecorded={(blob) => void submitVoice({ blob })}
          onError={(msg) => setToast(msg)}
        />
      )}

      {busy && <p role="status" className="text-center text-[14px] font-semibold text-[#DCEFE6]">{t("thinking", undefined, lang)}</p>}

      {(transcript || replyText) && (
        <section className="space-y-2 rounded-[18px] bg-white/10 p-3.5 text-[15px]">
          {transcript && <p><b className="text-[#DCEFE6]">{t("youSaid", undefined, lang)}:</b> {transcript}</p>}
          {replyText && <p><b className="text-[#DCEFE6]">{t("teduhSaid", undefined, lang)}:</b> {replyText}</p>}
          {lastAudio && !mute && (
            <button type="button" onClick={() => playBase64Mp3(lastAudio)} className="min-h-12 rounded-[12px] border border-white/25 bg-white/10 px-3 text-[13px] font-semibold">
              {t("replayAudio", undefined, lang)}
            </button>
          )}
        </section>
      )}

      {prefs.demoMode ? (
        <div className="space-y-2">
          {DEMO_VOICE_SAMPLES.map((sample) => (
            <button key={sample.id} type="button" onClick={() => playDemoVoiceSample(sample.id)} className="flex min-h-16 w-full items-center gap-3 rounded-[14px] border border-white/20 bg-white/10 px-3 text-left">
              <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[16px] text-[#0C3B2E]">▶</span>
              <span><b className="block text-[14px]">{t(DEMO_VOICE_COPY[sample.id].title, undefined, lang)}</b><span className="block text-[12px] text-white/75">“{t(DEMO_VOICE_COPY[sample.id].prompt, undefined, lang)}”</span></span>
            </button>
          ))}
        </div>
      ) : (
      <>
      <div className="flex flex-wrap gap-1.5">
        {quickChips.map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy}
            onClick={() => void submitVoice({ text: q })}
            className="min-h-12 rounded-full border border-white/25 bg-white/10 px-3 text-[13px] font-semibold text-white disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!textInput.trim() || busy) return;
          const q = textInput.trim();
          setTextInput("");
          void submitVoice({ text: q });
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={t("typePlaceholder", undefined, lang)}
          className="min-h-12 flex-1 rounded-[14px] border border-white/25 bg-white/10 px-3 text-[15px] text-white placeholder:text-white/60"
        />
        <button type="submit" disabled={busy || !textInput.trim()} className="min-h-12 rounded-[14px] bg-white px-4 font-bold text-[#0C3B2E] disabled:opacity-50">
          {t("send", undefined, lang)}
        </button>
      </form>
      </>
      )}

      <div className={`grid gap-2 ${prefs.demoMode ? "grid-cols-1" : "grid-cols-2"}`}>
        {!prefs.demoMode && <button type="button" onClick={toggleMute} aria-pressed={mute} className="min-h-12 rounded-[14px] border border-white/25 bg-white/10 px-2 text-[14px] font-semibold">
          {mute ? t("unmute", undefined, lang) : t("mute", undefined, lang)}
        </button>}
        <button type="button" onClick={() => void quickLog("rest")} className={`min-h-12 rounded-[14px] px-2 text-[14px] font-semibold ${resting ? "border border-[#E9B10A] bg-[#E9B10A]/20" : "border border-white/25 bg-white/10"}`}>
          {resting ? `${t("restEndBtn", undefined, lang)} · ${restMinShown}m` : t("rested", undefined, lang)}
        </button>
      </div>

      <UnwellOverlay ref={unwellRef} />
    </main>
  );
}
