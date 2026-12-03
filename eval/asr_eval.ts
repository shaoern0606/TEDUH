// ASR + intent evaluation runner: reads eval/fixtures/asr/labels.json and tests real audio clips when present.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { asrLangFor, transcribeAudio } from "../lib/ilmu/asr";
import { keywordFallback } from "../lib/ilmu/fallback";
import type { TodayPayload } from "../lib/today";

type AsrItem = { file: string; lang: string; said: string; intent: string };

const MOCK_TODAY = {
  risk: { level: "high", hiC: 41.2, tempC: 33, rhPct: 62, solarWm2: 710, label: { ms: "Bahaya", en: "Danger" }, band: "high", escalated: true, reason: "strong_sun", dataAgeMin: 3, ageState: "fresh", stale: false, cannotConfirm: false, message: null },
  plan: { restStart: "14:15", restEnd: "14:45", minutesUntil: 25, expectedLossRM: 3.1, busyLossRM: 9.5, avoidedHighMin: 30, reason: "min_loss", basis: "posterior_3_days", secondRest: null },
  spot: { name: "Petronas SS2", distanceM: 280, tier: "verified" },
} as unknown as TodayPayload;

async function main() {
  const dir = join(process.cwd(), "eval", "fixtures", "asr");
  const raw = JSON.parse(readFileSync(join(dir, "labels.json"), "utf8")) as { items: AsrItem[] };
  console.log("| File | Status | Transcript | Tool |");
  console.log("|---|---|---|---|");
  for (const item of raw.items) {
    const clipPath = join(dir, item.file);
    let transcript = item.said;
    let status = "label_only_clip_missing";
    if (existsSync(clipPath)) {
      const asr = await transcribeAudio(readFileSync(clipPath), item.file, asrLangFor(item.lang));
      if (asr.ok) {
        transcript = asr.text;
        status = `asr_ok (${asr.latencyMs} ms)`;
      } else {
        status = asr.reason;
      }
    }
    const r = keywordFallback(transcript, MOCK_TODAY, item.lang === "en" ? "en" : "ms");
    console.log(`| ${item.file} | ${status} | ${transcript} | ${r.toolTrace.map((x) => x.tool).join(",")} |`);
  }
}

void main();
