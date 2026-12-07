// POST /api/voice/ask — ASR (webm/mp4) or typed text -> agent tools -> guard -> TTS. Never stores audio bytes.
import { ensureDevice } from "@/lib/auth";
import type { HourlyRow } from "@/lib/earnings";
import { EARNINGS_HEADER, parseEarnings } from "@/lib/localEarnings";
import { answerVoiceQuestion } from "@/lib/ilmu/agent";
import { asrLangFor, transcribeAudio } from "@/lib/ilmu/asr";
import { speakText } from "@/lib/ilmu/tts";
import { checkRateLimit, clientRateKey } from "@/lib/ratelimit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getToday, parseTodayQuery } from "@/lib/today";
import { parseSpeed } from "@/lib/voiceSpeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_AUDIO_BYTES = 1024 * 1024; // 1 MB (~15 s opus/aac)

function audioExtension(mime: string, name: string): string {
  if (mime.includes("mp4") || mime.includes("aac") || name.endsWith(".mp4")) return "q.mp4";
  if (mime.includes("m4a") || name.endsWith(".m4a")) return "q.m4a";
  if (mime.includes("mpeg") || mime.includes("mp3") || name.endsWith(".mp3")) return "q.mp3";
  if (mime.includes("wav") || name.endsWith(".wav")) return "q.wav";
  return "q.webm";
}

const SPEED_DEFAULT = 1.0;

export async function POST(req: Request) {
  const device = await ensureDevice(req);
  const tokenHash = device.kind === "device" ? device.tokenHash : undefined;
  if (!checkRateLimit(clientRateKey("voice", req, tokenHash), 30, 3600_000)) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const ct = req.headers.get("content-type") ?? "";
  let transcriptInput = "";
  let audioFile: File | null = null;
  let langRaw = "ms";
  let voiceRaw = "voice_1";
  let speedInput: unknown = SPEED_DEFAULT;
  let mute = false;
  const qp = new URLSearchParams();

  if (ct.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (!form) return Response.json({ error: "bad_form" }, { status: 400 });
    const f = form.get("audio");
    if (f instanceof File) audioFile = f;
    const txt = form.get("text");
    if (typeof txt === "string") transcriptInput = txt.trim();
    langRaw = String(form.get("lang") ?? "ms");
    voiceRaw = String(form.get("voice") ?? "voice_1");
    speedInput = form.get("speed") ?? SPEED_DEFAULT;
    mute = form.get("mute") === "1" || form.get("mute") === "true";
    for (const k of ["lat", "lon", "area", "start", "end", "rest", "exp"]) {
      const v = form.get(k);
      if (typeof v === "string" && v) qp.set(k, v);
    }
  } else {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "bad_body" }, { status: 400 });
    transcriptInput = typeof body.text === "string" ? body.text.trim() : "";
    langRaw = typeof body.lang === "string" ? body.lang : "ms";
    voiceRaw = typeof body.voice === "string" ? body.voice : "voice_1";
    speedInput = body.speed ?? SPEED_DEFAULT;
    mute = Boolean(body.mute);
    for (const k of ["lat", "lon", "area", "start", "end", "rest", "exp"]) {
      if (typeof body[k] === "string" && body[k]) qp.set(k, body[k] as string);
      else if (typeof body[k] === "number") qp.set(k, String(body[k]));
    }
  }
  const speed = parseSpeed(speedInput);

  if (!audioFile && !transcriptInput) {
    return Response.json({ error: "missing_audio_or_text" }, { status: 400 });
  }
  if (audioFile) {
    if (audioFile.size === 0 || audioFile.size > MAX_AUDIO_BYTES) {
      return Response.json({ error: "audio_too_large" }, { status: 413 });
    }
    if (audioFile.type && !/^audio\/|video\/mp4|application\/octet-stream/.test(audioFile.type)) {
      return Response.json({ error: "unsupported_mime" }, { status: 415 });
    }
  }

  const lang = langRaw === "en" || langRaw === "zh" || langRaw === "ta" ? langRaw : "ms";
  qp.set("lang", lang);
  const parsedQ = parseTodayQuery(qp);
  if (!parsedQ.ok) return Response.json({ error: parsedQ.error }, { status: 400 });

  const db = getSupabaseAdmin();
  let earnings: HourlyRow[] | null = null;
  if (db && device.kind === "device") {
    const { data } = await db.from("earnings_hourly").select("day,hour,orders,rm").eq("user_id", device.userId);
    if (data && data.length > 0) {
      earnings = data.map((r) => ({ date: r.day, hour: r.hour, orders: r.orders, rm: Number(r.rm) }));
    }
  }

  // Same rule as /api/today: fall back to the earnings saved on the rider's phone.
  if (!earnings && !parsedQ.q.simulate) earnings = parseEarnings(req.headers.get(EARNINGS_HEADER));

  const today = await getToday(parsedQ.q, earnings, undefined, { skipPhrase: true });
  let transcript = transcriptInput;

  if (audioFile) {
    const buf = Buffer.from(await audioFile.arrayBuffer());
    const filename = audioExtension(audioFile.type, audioFile.name);
    const asr = await transcribeAudio(buf, filename, asrLangFor(lang));
    if (!asr.ok) {
      return Response.json({ error: asr.reason }, { status: asr.reason === "unconfigured" ? 503 : 502 });
    }
    transcript = asr.text;
    if (!transcript) {
      return Response.json({ error: "empty_transcript" }, { status: 422 });
    }
  }

  const reply = await answerVoiceQuestion(transcript, {
    today,
    lang,
    onLogEvent: async (type) => {
      if (!db || device.kind !== "device") return;
      await db.from("events").insert({
        user_id: device.userId,
        type,
        level: today.risk.level,
        hi_c: today.risk.hiC,
      });
    },
  });

  const voice = voiceRaw === "voice_2" || voiceRaw === "male" ? "voice_2" : "voice_1";
  const audioBase64 = mute ? null : await speakText(reply.text, lang, voice, speed);

  if (db && device.kind === "device") {
    await db
      .from("events")
      .insert({
        user_id: device.userId,
        type: "voice_turn",
        level: today.risk.level,
        hi_c: today.risk.hiC,
        payload: {
          transcript: transcript.slice(0, 160),
          replyText: reply.text.slice(0, 240),
          toolTrace: reply.toolTrace,
          guard: reply.guard,
          source: reply.source,
        },
      })
      .then(() => null, () => null);
  }

  return Response.json({
    transcript,
    replyText: reply.text,
    audioBase64,
    toolTrace: reply.toolTrace,
    guard: reply.guard,
    openUnwell: reply.openUnwell,
    logged: reply.logged ?? null,
    source: reply.source,
  });
}
