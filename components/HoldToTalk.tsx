"use client";
import { useEffect, useRef, useState } from "react";
import { t, type UiLang } from "@/lib/i18n";
import { MicIcon } from "./icons";

const MAX_RECORD_MS = 15_000;
const MIN_RECORD_MS = 500;

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

export function HoldToTalk({
  disabled,
  lang,
  onFirstInteract,
  onRecorded,
  onError,
}: {
  disabled: boolean;
  lang: UiLang;
  onFirstInteract: () => void;
  onRecorded: (blob: Blob) => void;
  onError: (msg: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (tickRef.current) clearInterval(tickRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  async function start() {
    if (disabled || recording) return;
    onFirstInteract();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError(t("micUnsupported", undefined, lang));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const mimeType = pickMime();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        if (timerRef.current) clearTimeout(timerRef.current);
        if (tickRef.current) clearInterval(tickRef.current);
        setElapsedSec(0);
        const heldMs = Date.now() - startedAtRef.current;
        if (heldMs < MIN_RECORD_MS) {
          onError(t("holdLonger", undefined, lang));
          return;
        }
        const type = rec.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        if (blob.size > 0) onRecorded(blob);
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      tickRef.current = setInterval(() => {
        setElapsedSec(Math.min(15, Math.floor((Date.now() - startedAtRef.current) / 1000)));
      }, 250);
      timerRef.current = setTimeout(() => stop(), MAX_RECORD_MS);
    } catch {
      onError(t("micDenied", undefined, lang));
    }
  }

  function stop() {
    if (!recording) return;
    setRecording(false);
    if (tickRef.current) clearInterval(tickRef.current);
    if (recRef.current && recRef.current.state !== "inactive") {
      recRef.current.stop();
    }
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        void start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) void start(); }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") stop(); }}
      className={`flex min-h-[168px] w-full touch-none select-none flex-col items-center justify-center gap-2 rounded-[26px] border-2 px-4 text-center transition-colors ${
        recording
          ? "border-[#E9B10A] bg-[#E2580B] text-white"
          : "border-white/25 bg-[#0E6B4E] text-white active:bg-[#148663]"
      } disabled:opacity-50`}
    >
      <MicIcon size={44} />
      <span className="font-[family-name:var(--font-display)] text-[22px]">
        {recording ? t("releaseToSend", undefined, lang) : t("holdToTalk", undefined, lang)}
      </span>
      <span className="text-[13px] text-white/85">
        {recording ? `${t("listening", undefined, lang)} ${elapsedSec}s` : "≤ 15 s · BM / EN"}
      </span>
    </button>
  );
}
