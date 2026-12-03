// scripts/ilmu-smoke.ts — lists ILMU models, then one tiny call per configured model. Never prints the key.
// Run: npm run smoke:ilmu
import { deflateSync } from "node:zlib";
import type OpenAI from "openai";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** 16x16 solid orange 8-bit RGB PNG. */
function tinyPng(): Buffer {
  const w = 16;
  const h = 16;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [255, 140, 0]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** 1 s, 16 kHz mono 16-bit PCM WAV of a 440 Hz tone. */
function toneWav(): Buffer {
  const rate = 16000;
  const data = Buffer.alloc(rate * 2);
  for (let i = 0; i < rate; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // no .env.local: rely on the process environment
  }
  const key = process.env.ILMU_API_KEY;
  if (!key) {
    console.log("ILMU_API_KEY not set: skipping the ILMU smoke test (features will use template fallbacks).");
    return;
  }
  const scrub = (s: string) => s.split(key).join("[redacted]").replace(/\s+/g, " ").slice(0, 70);

  const { M, getIlmu, callIlmu } = await import("../lib/ilmu/client");
  const { toFile } = await import("openai");
  const ilmu = getIlmu();
  if (!ilmu) return;

  let ids: string[] = [];
  try {
    const list = await ilmu.models.list();
    ids = list.data.map((m) => m.id);
    console.log(`GET /v1/models: ${ids.length} models: ${ids.join(", ")}`);
  } catch (e) {
    console.log(`GET /v1/models FAILED: ${scrub(e instanceof Error ? e.message : String(e))}`);
  }

  const checks: [keyof typeof M, (c: OpenAI) => Promise<unknown>][] = [
    [
      "vision",
      (c) =>
        c.chat.completions.create({
          model: M.vision,
          max_tokens: 20,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: "What colour is this image? One word." },
                { type: "image_url", image_url: { url: `data:image/png;base64,${tinyPng().toString("base64")}` } },
              ],
            },
          ],
        }),
    ],
    [
      "asr",
      async (c) =>
        c.audio.transcriptions.create({
          model: M.asr,
          file: await toFile(toneWav(), "tone.wav", { type: "audio/wav" }),
          language: "ms",
        }),
    ],
    [
      "tts",
      async (c) => {
        const audio = await c.audio.speech.create({
          model: M.tts,
          input: "Ujian TEDUH",
          voice: "voice_1",
          response_format: "mp3",
          // ILMU extensions are not in the SDK types: pass them as extra body properties.
          ...({ language: "ms", pronunciation_dictionary: { TEDUH: "teh-duh" } } as object),
        } as never);
        const bytes = (await audio.arrayBuffer()).byteLength;
        if (!bytes) throw new Error("empty audio");
        return { bytes };
      },
    ],
    [
      "mini",
      (c) =>
        c.chat.completions.create({
          model: M.mini,
          max_tokens: 10,
          messages: [{ role: "user", content: "Balas dengan satu perkataan: OK" }],
        }),
    ],
    [
      "agent",
      (c) =>
        c.chat.completions.create({
          model: M.agent,
          max_tokens: 50,
          tool_choice: "auto",
          tools: [
            {
              type: "function",
              function: {
                name: "get_risk",
                description: "Current heat level for the rider's grid",
                parameters: { type: "object", properties: {}, required: [] },
              },
            },
          ],
          messages: [{ role: "user", content: "Apa tahap panas sekarang?" }],
        }),
    ],
  ];

  const rows = [];
  for (const [name, run] of checks) {
    const id = M[name];
    const r = await callIlmu(`smoke:${name}`, id, run);
    rows.push({
      model: name,
      id,
      listed: ids.length ? (ids.includes(id) ? "yes" : "MISSING") : "?",
      result: r.ok ? "OK" : "FAIL",
      latency_ms: r.ok ? r.latency_ms : "",
      error: r.ok ? "" : scrub(r.error ?? r.reason),
    });
  }
  console.table(rows);
  if (rows.some((r) => r.listed === "MISSING")) {
    console.log(`Configured model IDs marked MISSING are not in /v1/models. Available: ${ids.join(", ")}`);
  }
  if (rows.some((r) => r.result === "FAIL")) process.exitCode = 1;
}

main().catch((e) => {
  const key = process.env.ILMU_API_KEY;
  const msg = e instanceof Error ? e.message : String(e);
  console.error(`smoke failed: ${key ? msg.split(key).join("[redacted]") : msg}`);
  process.exitCode = 1;
});
