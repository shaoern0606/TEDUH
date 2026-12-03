// Earnings screenshot OCR via ILMU Vision (with mini fallback). Server-only. Images stay in memory only.
import { validateOrders, type OrderError } from "@/lib/earnings";
import { callIlmu, M } from "@/lib/ilmu/client";
import { loadPrompt } from "@/lib/prompts";

const PLATFORMS = ["grab", "foodpanda", "shopeefood", "lalamove", "unknown"] as const;
export type Platform = (typeof PLATFORMS)[number];

export type ScannedRow = {
  time: string;
  amountRM: number;
  confidence: number;
  lowConfidence: boolean;
};

export type VisionScanResult = {
  platform: Platform;
  date: string;
  rows: ScannedRow[];
  screenTotalRM: number | null;
  sumRM: number;
  sumMatches: boolean | null;
  errors: OrderError[];
};

const FALLBACK_PROMPT = `You read a screenshot of a Malaysian food-delivery rider's earnings/history page (Grab, Foodpanda, ShopeeFood or Lalamove).
Return JSON only:
{"platform": "grab|foodpanda|shopeefood|lalamove|unknown",
 "date": "YYYY-MM-DD or null",
 "rows": [{"time":"HH:MM","amountRM": number,"confidence": 0-1}],
 "screenTotalRM": number or null}`;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function normaliseVisionOutput(raw: unknown, fallbackDate: string): VisionScanResult {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const platform: Platform = PLATFORMS.includes(o.platform as Platform) ? (o.platform as Platform) : "unknown";
  const date = typeof o.date === "string" && ISO_DATE.test(o.date) ? o.date : fallbackDate;
  const screenTotalRM = typeof o.screenTotalRM === "number" && Number.isFinite(o.screenTotalRM) ? Math.round(o.screenTotalRM * 100) / 100 : null;
  const rawRows = Array.isArray(o.rows) ? o.rows : [];
  const rows: ScannedRow[] = rawRows
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
    .map((r) => {
      const time = typeof r.time === "string" ? r.time.trim() : "";
      const amountRM = typeof r.amountRM === "number" ? Math.round(r.amountRM * 100) / 100 : Number(r.amountRM);
      const confidence = typeof r.confidence === "number" && Number.isFinite(r.confidence) ? Math.min(1, Math.max(0, r.confidence)) : 0.5;
      return { time, amountRM, confidence, lowConfidence: confidence < 0.7 };
    });

  const v = validateOrders(rows, screenTotalRM ?? undefined);
  return {
    platform,
    date,
    rows,
    screenTotalRM,
    sumRM: v.sumRM,
    sumMatches: v.sumMatches,
    errors: v.errors,
  };
}

export async function scanEarnings(
  imageBase64: string,
  mime: string,
  fallbackDate: string,
): Promise<{ ok: true; data: VisionScanResult; model: string; latencyMs: number } | { ok: false; reason: string }> {
  const prompt = loadPrompt("vision-earnings.v1.md", FALLBACK_PROMPT);
  const models = [M.vision, M.mini];

  for (const model of models) {
    const res = await callIlmu("vision_earnings", model, (c) =>
      c.chat.completions.create({
        model,
        response_format: { type: "json_object" },
        temperature: 0,
        messages: [
          { role: "system", content: prompt },
          {
            role: "user",
            content: [
              { type: "text", text: "Extract the orders from this earnings screenshot." },
              { type: "image_url", image_url: { url: `data:${mime};base64,${imageBase64}` } },
            ],
          },
        ],
      }),
    );
    if (!res.ok) {
      if (res.reason === "unconfigured" || res.reason === "budget") return { ok: false, reason: res.reason };
      continue;
    }
    const content = res.value.choices[0]?.message?.content ?? "{}";
    try {
      const parsed: unknown = JSON.parse(content);
      return { ok: true, data: normaliseVisionOutput(parsed, fallbackDate), model, latencyMs: res.latency_ms };
    } catch {
      continue;
    }
  }
  return { ok: false, reason: "scan_failed" };
}
