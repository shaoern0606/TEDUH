// OCR evaluation runner: reads eval/fixtures/ocr/labels.json and tests real screenshot files when present.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validateOrders } from "../lib/earnings";
import { scanEarnings } from "../lib/ilmu/vision";

type LabelItem = { file: string; platform: string; screenTotalRM: number; rows: { time: string; amountRM: number }[] };

async function main() {
  const dir = join(process.cwd(), "eval", "fixtures", "ocr");
  const raw = JSON.parse(readFileSync(join(dir, "labels.json"), "utf8")) as { items: LabelItem[] };
  console.log("| File | Status | Rows | Sum Matches |");
  console.log("|---|---|---|---|");
  for (const item of raw.items) {
    const imgPath = join(dir, item.file);
    if (!existsSync(imgPath)) {
      const v = validateOrders(item.rows, item.screenTotalRM);
      console.log(`| ${item.file} | fixture_image_missing (label checked) | ${item.rows.length} | ${v.sumMatches} |`);
      continue;
    }
    const b64 = readFileSync(imgPath).toString("base64");
    const res = await scanEarnings(b64, "image/jpeg", "2026-12-03");
    if (!res.ok) {
      console.log(`| ${item.file} | ${res.reason} | - | - |`);
      continue;
    }
    console.log(`| ${item.file} | ok (${res.latencyMs} ms) | ${res.data.rows.length}/${item.rows.length} | ${res.data.sumMatches} |`);
  }
}

void main();
