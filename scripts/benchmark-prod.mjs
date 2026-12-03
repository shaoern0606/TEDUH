// Comprehensive benchmark, API edge-case, auto-registration, and mobile tap-target audit against live TEDUH.
import { chromium } from "@playwright/test";

const BASE = process.env.TEDUH_URL ?? "https://teduh-xi.vercel.app";
let passed = 0;
let failed = 0;

function check(ok, msg) {
  if (ok) {
    passed++;
    console.log(`PASS ${msg}`);
  } else {
    failed++;
    console.error(`FAIL ${msg}`);
  }
}

// Minimal valid 0.6s 16kHz PCM WAV buffer (silent) for multipart ASR boundary test
function makeWavBuffer(seconds = 0.6) {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * seconds);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

// 1. Performance benchmarks
const tHome0 = Date.now();
const homeRes = await fetch(`${BASE}/`);
const homeMs = Date.now() - tHome0;
check(homeRes.status === 200 && homeMs < 2000, `perf: GET / 200 in ${homeMs} ms (< 2000 ms)`);

// Warm /api/today latency
await fetch(`${BASE}/api/today?lat=3.11&lon=101.61&lang=ms`);
const tToday0 = Date.now();
const todayWarm = await fetch(`${BASE}/api/today?lat=3.11&lon=101.61&lang=ms`);
const todayMs = Date.now() - tToday0;
check(todayWarm.status === 200 && todayMs < 2000, `perf: GET /api/today warm 200 in ${todayMs} ms (< 2000 ms)`);

// Voice turns latency benchmark (3 turns, check p95 < 5000 ms)
const voiceTimes = [];
for (const q of ["bila rehat?", "tahap panas sekarang?", "tempat teduh dekat?"]) {
  const t0 = Date.now();
  const r = await fetch(`${BASE}/api/voice/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: q, lang: "ms", mute: true }),
  });
  const ms = Date.now() - t0;
  voiceTimes.push(ms);
  check(r.status === 200, `voice benchmark query "${q}" -> 200 (${ms} ms)`);
}
voiceTimes.sort((a, b) => a - b);
const p95Voice = voiceTimes[voiceTimes.length - 1];
check(p95Voice < 5000, `perf: voice p95 = ${p95Voice} ms (< 5000 ms)`);

// 2. API validation & negative edge cases
check((await fetch(`${BASE}/api/today?lat=abc&lon=101`)).status === 400, "edge: invalid lat/lon -> 400");
check((await fetch(`${BASE}/api/today?start=21:00&end=10:00`)).status === 400, "edge: shiftEnd <= shiftStart -> 400");
check((await fetch(`${BASE}/api/today?rest=45`)).status === 400, "edge: invalid rest=45 -> 400");

const simData = await (await fetch(`${BASE}/api/today?simulate=noon`)).json();
check(simData.simulated === true && Math.abs(simData.risk.hiC - 42.2) <= 0.5 && simData.risk.level === "high", `edge: simulate=noon HI=${simData.risk.hiC} level=${simData.risk.level}`);

// Live GPS reverse-geocoding & OSM Overpass shade spots across Malaysia
{
  const penang = await (await fetch(`${BASE}/api/today?lat=5.414&lon=100.329&lang=en`)).json();
  check(
    penang.location?.source === "gps" &&
      Boolean(penang.location?.label) &&
      !/Petaling Jaya/i.test(penang.location?.label ?? "") &&
      Boolean(penang.spot?.name) &&
      (penang.spot?.distanceM ?? 99999) <= 2500,
    `loc: Penang GPS -> label="${penang.location?.label}" spot="${penang.spot?.name}" (${penang.spot?.distanceM}m)`,
  );
  const um = await (await fetch(`${BASE}/api/today?lat=3.120&lon=101.653&lang=en`)).json();
  check(
    um.location?.source === "gps" && Boolean(um.location?.label) && Boolean(um.spot?.name),
    `loc: UM GPS -> label="${um.location?.label}" spot="${um.spot?.name}" (${um.spot?.distanceM}m)`,
  );
  const searchRes = await (await fetch(`${BASE}/api/location/search?q=Universiti%20Malaya`)).json();
  check(Array.isArray(searchRes.results) && searchRes.results.length > 0, `loc: /api/location/search returned ${searchRes.results?.length ?? 0} match(es)`);
}

// Scan boundaries
check((await fetch(`${BASE}/api/earnings/scan`, { method: "POST", body: new FormData() })).status === 400, "edge: scan missing image -> 400");
{
  const fd = new FormData();
  fd.append("image", new Blob(["hello"], { type: "text/plain" }), "bad.txt");
  check((await fetch(`${BASE}/api/earnings/scan`, { method: "POST", body: fd })).status === 415, "edge: scan unsupported MIME -> 415");
}
{
  const fd = new FormData();
  fd.append("image", new Blob([new Uint8Array(4 * 1024 * 1024 + 10)], { type: "image/jpeg" }), "big.jpg");
  check((await fetch(`${BASE}/api/earnings/scan`, { method: "POST", body: fd })).status === 413, "edge: scan >4MB -> 413");
}

// Voice boundaries
check((await fetch(`${BASE}/api/voice/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) })).status === 400, "edge: voice empty -> 400");
{
  const fd = new FormData();
  fd.append("audio", new Blob(["hello"], { type: "text/plain" }), "bad.txt");
  check((await fetch(`${BASE}/api/voice/ask`, { method: "POST", body: fd })).status === 415, "edge: voice unsupported MIME -> 415");
}
{
  const fd = new FormData();
  fd.append("audio", new Blob([new Uint8Array(1024 * 1024 + 10)], { type: "audio/webm" }), "big.webm");
  check((await fetch(`${BASE}/api/voice/ask`, { method: "POST", body: fd })).status === 413, "edge: voice >1MB -> 413");
}
{
  const fd = new FormData();
  fd.append("audio", new Blob([makeWavBuffer(0.6)], { type: "audio/wav" }), "test.wav");
  fd.append("lang", "ms");
  fd.append("mute", "1");
  const wavRes = await fetch(`${BASE}/api/voice/ask`, { method: "POST", body: fd });
  check(wavRes.status === 200 || wavRes.status === 422, `edge: real WAV audio multipart -> ${wavRes.status} (never 500)`);
}

// Cron auth check
check((await fetch(`${BASE}/api/cron/check`, { method: "POST" })).status === 401, "edge: cron without CRON_SECRET -> 401");

// Auto-registration (ensureDevice) without visiting /mula
{
  const freshToken = "f".repeat(64);
  const auth = { Authorization: `Bearer ${freshToken}` };
  const earnRes = await fetch(`${BASE}/api/earnings/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body: JSON.stringify({ date: "2026-12-03", rows: [{ time: "12:10", amountRM: 7.0 }] }),
  });
  const earnJson = await earnRes.json();
  check(earnRes.status === 200 && earnJson.saved === true, "edge: skip /mula -> ensureDevice auto-registers and saves earnings");
  const delRes = await fetch(`${BASE}/api/user`, { method: "DELETE", headers: auth });
  check(delRes.status === 200 && (await delRes.json()).deleted === true, "edge: DELETE /api/user cleans up auto-registered user");
}

// 3. Mobile Layout & Tap-Target Audit across all 7 routes at 360x800 and 390x844
const browser = await chromium.launch();
try {
  for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    for (const route of ["/", "/pendapatan", "/tunggu", "/mula", "/demo", "/ai", "/privasi"]) {
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      if (route === "/") await page.locator("section.canopy").waitFor({ timeout: 15000 });
      const audit = await page.evaluate(() => {
        const sw = document.documentElement.scrollWidth;
        const iw = window.innerWidth;
        const small = [];
        for (const el of document.querySelectorAll("button, a[href]")) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          // Inline text links inside prose are excluded; standalone controls/nav buttons must be >= 44px
          const cls = el.className || "";
          if (el.tagName === "A" && !cls.includes("flex") && !cls.includes("grid") && !cls.includes("min-h")) continue;
          if (r.height < 44) small.push(`${el.tagName}:${(el.textContent || "").trim().slice(0, 20)}(${Math.round(r.height)}px)`);
        }
        return { sw, iw, small };
      });
      check(audit.sw <= audit.iw, `layout ${route} ${vp.width}x${vp.height}: no horizontal overflow (${audit.sw} <= ${audit.iw})`);
      check(audit.small.length === 0, `tap-targets ${route} ${vp.width}x${vp.height}: all buttons/controls >= 44px${audit.small.length ? " small=" + audit.small.join(",") : ""}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(`\nBenchmark & Edge-Case suite: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
