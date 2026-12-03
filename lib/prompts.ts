// Loads committed markdown prompts from /prompts so /ai and runtime stay aligned. Server-only.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const cache = new Map<string, string>();

export function loadPrompt(name: string, fallback: string): string {
  const hit = cache.get(name);
  if (hit !== undefined) return hit;
  try {
    const content = readFileSync(join(process.cwd(), "prompts", name), "utf8").trim();
    if (content) {
      cache.set(name, content);
      return content;
    }
  } catch { /* fall back to inline string */ }
  return fallback;
}
