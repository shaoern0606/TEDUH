// lib/ilmu/client.ts — ILMU (OpenAI-compatible) client. Server-only.
// Callers go through callIlmu(); on { ok: false } they use their template fallback (CLAUDE.md product rule 2).
import OpenAI from "openai";
import { getSupabaseAdmin } from "@/lib/supabase/server";

if (typeof window !== "undefined") {
  throw new Error("lib/ilmu/client is server-only");
}

export const M = {
  vision: process.env.ILMU_MODEL_VISION || "ilmu-vision-v1.3",
  agent: process.env.ILMU_MODEL_AGENT || "ilmu-v3.1",
  mini: process.env.ILMU_MODEL_MINI || "ilmu-mini-v3.3",
  asr: process.env.ILMU_MODEL_ASR || "ilmu-asr-v4.2",
  tts: process.env.ILMU_MODEL_TTS || "ilmu-tts-v2.1",
} as const;

export type IlmuStatus = "configured" | "unconfigured";

export function ilmuStatus(): IlmuStatus {
  return process.env.ILMU_API_KEY ? "configured" : "unconfigured";
}

let client: OpenAI | null = null;

/** null when ILMU_API_KEY is empty: every feature then uses its fallback. */
export function getIlmu(): OpenAI | null {
  const apiKey = process.env.ILMU_API_KEY;
  if (!apiKey) return null;
  client ??= new OpenAI({
    apiKey,
    baseURL: process.env.ILMU_BASE_URL || "https://api.ilmu.ai/v1",
    timeout: 8000,
    maxRetries: 1,
  });
  return client;
}

export type IlmuLog = {
  feature: string;
  model: string;
  latency_ms: number;
  fallback: boolean;
  guard_reason?: string | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
  lang?: string | null;
  audio_sec?: number | null;
};

/** Writes one ilmu_logs row when Supabase is configured; no-op otherwise. Never throws. */
// Process-local fallback log (last 500 calls) so /api/ai-stats shows live telemetry
// even when Supabase logging fails or is unconfigured. Resets on cold start.
const memLogs: (IlmuLog & { at: string })[] = [];

export function memIlmuLogs(): (IlmuLog & { at: string })[] {
  return memLogs;
}

export async function logIlmu(entry: IlmuLog): Promise<void> {
  const at = new Date().toISOString();
  memLogs.push({ ...entry, at });
  if (memLogs.length > 500) memLogs.splice(0, memLogs.length - 500);
  const db = getSupabaseAdmin();
  if (!db) return;
  try {
    await db.from("ilmu_logs").insert(entry);
  } catch {
    // logging must never break a feature
  }
}

/**
 * Replaces the success row of a call that was later rejected by the guard with the final
 * rejection outcome — one row per call, so /ai and /how report an honest fallback rate.
 * (PDF task 4: a rejection used to be logged as a SECOND row, double-counting the call.)
 */
export async function replaceLastIlmuLog(feature: string, guard_reason: string): Promise<void> {
  // in-memory: flip the newest matching success row to the rejection
  for (let i = memLogs.length - 1; i >= 0; i--) {
    const r = memLogs[i];
    if (r.feature === feature && !r.fallback) {
      r.fallback = true;
      r.guard_reason = guard_reason;
      break;
    }
  }
  const db = getSupabaseAdmin();
  if (!db) return;
  try {
    await db
      .from("ilmu_logs")
      .update({ fallback: true, guard_reason })
      .eq("feature", feature)
      .eq("fallback", false)
      .order("at", { ascending: false })
      .limit(1);
  } catch { /* logging must never break a feature */ }
}

// shortcut: per-instance in-memory spend estimate with flat assumed prices; it resets on cold start.
// Revisit when ILMU pricing is known: sum the day's ilmu_logs tokens in the DB instead.
const EST_RM_PER_1K_TOKENS = 0.01;
const EST_RM_PER_CALL_WITHOUT_USAGE = 0.01; // ASR/TTS report no token usage
const spend = { day: "", rm: 0 };

function spentToday(): number {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
  if (spend.day !== day) {
    spend.day = day;
    spend.rm = 0;
  }
  return spend.rm;
}

function addSpend(tokens: number | null): void {
  spentToday();
  spend.rm += tokens === null ? EST_RM_PER_CALL_WITHOUT_USAGE : (tokens / 1000) * EST_RM_PER_1K_TOKENS;
}

export function overBudget(): boolean {
  const budget = Number(process.env.ILMU_DAILY_BUDGET_RM || "5");
  return Number.isFinite(budget) && spentToday() >= budget;
}

export type IlmuFailure = "unconfigured" | "budget" | "error";
export type IlmuResult<T> =
  | { ok: true; value: T; latency_ms: number }
  | { ok: false; reason: IlmuFailure; error?: string };

type Usage = { prompt_tokens?: number; completion_tokens?: number };

/** Runs one ILMU call with the budget breaker and logging. Never throws. */
export async function callIlmu<T>(
  feature: string,
  model: string,
  run: (c: OpenAI) => Promise<T>,
  extra: Pick<IlmuLog, "lang" | "audio_sec"> = {},
): Promise<IlmuResult<T>> {
  const c = getIlmu();
  if (!c) return { ok: false, reason: "unconfigured" };
  if (overBudget()) {
    await logIlmu({ feature, model, latency_ms: 0, fallback: true, guard_reason: "budget", ...extra });
    return { ok: false, reason: "budget" };
  }
  const t0 = Date.now();
  try {
    const value = await run(c);
    const latency_ms = Date.now() - t0;
    const usage = (value as { usage?: Usage } | null)?.usage;
    const tokens_in = usage?.prompt_tokens ?? null;
    const tokens_out = usage?.completion_tokens ?? null;
    addSpend(usage ? (tokens_in ?? 0) + (tokens_out ?? 0) : null);
    await logIlmu({ feature, model, latency_ms, fallback: false, tokens_in, tokens_out, ...extra });
    return { ok: true, value, latency_ms };
  } catch (e) {
    await logIlmu({ feature, model, latency_ms: Date.now() - t0, fallback: true, guard_reason: "error", ...extra });
    return { ok: false, reason: "error", error: e instanceof Error ? e.message.slice(0, 200) : "unknown error" };
  }
}
