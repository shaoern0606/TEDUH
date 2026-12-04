// GET /api/ai-stats (24h ilmu_logs + last anonymised voice_turn) & POST /api/ai-stats (live guard tester).
import { memIlmuLogs } from "@/lib/ilmu/client";
import { guard } from "@/lib/ilmu/guard";
import { alertTemplate, type PhraseFacts } from "@/lib/ilmu/phrase";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_FACTS: PhraseFacts = {
  level: "high",
  hiC: 42.2,
  tempC: 34,
  rhPct: 60,
  escalationReason: "strong_sun",
  restStart: "14:15",
  restEnd: "14:45",
  lossRM: 3.1,
  spotName: "Petronas SS2",
  planReason: "min_loss_in_high",
};

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarize(rows: { latency_ms: unknown; fallback: unknown; lang?: unknown }[]) {
  const latencies = rows.map((r) => Number(r.latency_ms)).filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  const fallbacks = rows.filter((r) => Boolean(r.fallback)).length;
  const languages: Record<string, number> = {};
  for (const r of rows) {
    const l = typeof r.lang === "string" && r.lang ? r.lang : "ms";
    languages[l] = (languages[l] ?? 0) + 1;
  }
  return {
    calls: rows.length,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    fallbackRatePct: rows.length > 0 ? Math.round((fallbacks / rows.length) * 100) : 0,
    languages,
  };
}

export async function GET() {
  const db = getSupabaseAdmin();
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();

  // Always include the process-local counter: it records calls even when DB
  // logging fails (quota, RLS, cold-start race), so /ai never shows a false zero.
  const mem = memIlmuLogs()
    .filter((r) => r.at >= since)
    .map((r) => ({ latency_ms: r.latency_ms, fallback: r.fallback, lang: r.lang, at: r.at }));

  if (!db) {
    return Response.json({ configured: false, stats: summarize(mem), lastVoiceTurn: null });
  }

  const [{ data: logs }, { data: turns }] = await Promise.all([
    db.from("ilmu_logs").select("latency_ms,fallback,lang,at").gte("at", since).limit(500),
    db.from("events").select("at,payload").eq("type", "voice_turn").order("at", { ascending: false }).limit(1),
  ]);

  // Merge DB rows with in-memory rows not yet present in the DB.
  const dbKeys = new Set((logs ?? []).map((r) => `${String(r.at)}:${r.latency_ms}`));
  const missing = mem.filter((r) => !dbKeys.has(`${r.at}:${r.latency_ms}`));
  const rows = [...(logs ?? []), ...missing];

  const last = turns?.[0];
  return Response.json({
    configured: true,
    stats: summarize(rows),
    lastVoiceTurn: last ? { at: last.at, ...(last.payload as object) } : null,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: unknown; facts?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text : "";
  const facts = body?.facts && typeof body.facts === "object" ? body.facts : DEFAULT_FACTS;
  const template = alertTemplate(DEFAULT_FACTS, "ms");
  const result = guard(text, facts, template);
  return Response.json({ ...result, facts, template });
}
