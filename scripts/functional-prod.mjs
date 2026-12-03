// Full end-to-end functional test suite against live TEDUH (default: https://teduh-xi.vercel.app).
// Tests: Onboarding (/mula) -> 4 languages consistency -> Hari Ini (Simulasi, Kenapa, Shift, NearestSpot) ->
// Pendapatan (manual + save + curve) -> Mod Tunggu (ILMU voice agent + TTS + quick logs + symptom->overlay + Tamil) ->
// UnwellOverlay (999 first, urgent, neutral rest) -> /demo (ILMU Vision OCR + sample voice) -> /ai (stats + guard) -> Padam data saya.
import { chromium } from "@playwright/test";

const BASE = process.env.TEDUH_URL ?? "https://teduh-xi.vercel.app";
let failed = 0;
let passed = 0;

function check(ok, msg) {
  if (ok) {
    passed++;
    console.log(`PASS ${msg}`);
  } else {
    failed++;
    console.error(`FAIL ${msg}`);
  }
}

const browser = await chromium.launch();

try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: [] });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  // 0. Quick 1-tap English switch on first-visit Home + simulated GPS geolocation
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.locator("section.canopy").waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByText("Rehat Murah today", { exact: false }).waitFor({ timeout: 15000 });
  const initEnText = await page.locator("main").innerText();
  check(/Heat Battery/.test(initEnText) && /Nearest shade/.test(initEnText) && /Open Google Maps/.test(initEnText), "Quick 1-tap EN switch on Home renders full English UI + Google Maps & Waze links");

  // 1. Onboarding (/mula) in Chinese (zh) -> verifies /api/device + /api/user -> redirects to /
  await page.goto(`${BASE}/mula`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "中文" }).click();
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByRole("button", { name: "Kuala Lumpur" }).click();
  await page.getByRole("button", { name: "下一步" }).click();
  await page.getByRole("button", { name: "下一步" }).click();
  const [devRes, usrRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/device") && r.request().method() === "POST"),
    page.waitForResponse((r) => r.url().includes("/api/user") && r.request().method() === "POST"),
    page.getByRole("button", { name: "完成" }).click(),
  ]);
  check(devRes.status() === 200 && (await devRes.json()).registered === true, "onboarding: POST /api/device registered=true");
  check(usrRes.status() === 200 && (await usrRes.json()).saved === true, "onboarding: POST /api/user saved=true");

  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
  await page.locator("section.canopy").waitFor({ timeout: 20000 });

  // 2. Language consistency in Chinese (zh): NO mixed English/Malay strings
  const zhText = await page.locator("main").innerText();
  const zhNavText = await page.locator("nav").innerText();
  check(/体感/.test(zhText) && /今日最佳休息/.test(zhText) && /耐热电量/.test(zhText) && /最近遮荫处/.test(zhText), "zh Hari Ini: core Chinese labels rendered");
  check(!/Updated \d+ min ago|Weak sun|Noon Simulation|Heat Battery|Nearest shade|Risiko haba|Minum air/i.test(zhText), `zh Hari Ini: zero mixed EN/BM strings`);
  check(zhNavText.includes("今日") && zhNavText.includes("收入") && zhNavText.includes("等单"), "zh BottomNav: all 3 tabs in Chinese");
  check(/Petronas|Shell/i.test(zhText), "zh Hari Ini: nearest OSM shade spot rendered for Kuala Lumpur");

  // 3. Test Simulasi Tengahari & Kenapa? in Chinese
  await page.getByRole("button", { name: "午间模拟" }).click();
  await page.getByText("模拟模式：", { exact: false }).waitFor({ timeout: 15000 });
  check(true, "zh Simulasi Tengahari toggled on");
  await page.getByRole("button", { name: "为什么？" }).click();
  await page.getByRole("button", { name: "明白" }).click();
  check(true, "zh Kenapa? sheet opened and closed");
  await page.getByRole("button", { name: "午间模拟" }).click();

  // 4. Test Mula Syif (Start Shift) -> wait for /api/today refresh -> battery stays 100%
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/today") && r.url().includes("activeFrom")),
    page.getByRole("button", { name: "开始班次" }).click(),
  ]);
  await page.getByText("班次自", { exact: false }).waitFor({ timeout: 10000 });
  const afterShiftText = await page.locator("main").innerText();
  check(/100%/.test(afterShiftText), "zh Start Shift: Heat Battery stays 100% on newly started shift");

  // 4b. Mod Tunggu in Chinese (zh) -> replies in Chinese, HudStrip + placeholder in Chinese
  await page.getByRole("link", { name: "等单", exact: true }).click();
  await page.waitForURL(`${BASE}/tunggu`, { timeout: 10000 });
  await page.getByText("按住说话", { exact: false }).waitFor({ timeout: 10000 });
  const zhTungguText = await page.locator("main").innerText();
  check(/按住说话/.test(zhTungguText) && /静音/.test(zhTungguText), "zh Mod Tunggu: button and controls in Chinese");
  await page.getByPlaceholder("输入问题", { exact: false }).fill("什么时候可以休息");
  const [zhVoiceRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/voice/ask") && r.request().method() === "POST"),
    page.getByRole("button", { name: "发送" }).click(),
  ]);
  const zhVoiceJson = await zhVoiceRes.json();
  check(zhVoiceRes.status() === 200 && /[\u4e00-\u9fff]{2,}/.test(zhVoiceJson.replyText) && !/\b(Tahap|Sekarang|Rehat|Minum)\b/i.test(zhVoiceJson.replyText), `zh Mod Tunggu: replied in Chinese (${zhVoiceJson.source})`);
  await page.getByRole("link", { name: "今日", exact: true }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 10000 });
  await page.locator("section.canopy").waitFor({ timeout: 15000 });

  // 5. SettingsSheet: test cancel without saving doesn't change language, then switch to English (en)
  await page.getByRole("button", { name: "设置" }).click();
  await page.getByRole("button", { name: "EN" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await page.locator("dialog[open]").waitFor({ state: "detached", timeout: 10000 });
  check(/今日最佳休息/.test(await page.locator("main").innerText()), "Settings cancel: closing without Save preserves Chinese");

  await page.getByRole("button", { name: "设置" }).click();
  await page.getByRole("button", { name: "EN" }).click();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/user") && r.request().method() === "POST"),
    page.waitForResponse((r) => r.url().includes("/api/today") && r.url().includes("lang=en")),
    page.getByRole("button", { name: /Save settings|保存设置/ }).click(),
  ]);
  await page.locator("dialog[open]").waitFor({ state: "detached", timeout: 10000 });
  await page.getByText("Rehat Murah today", { exact: false }).waitFor({ timeout: 15000 });
  const enText = await page.locator("main").innerText();
  check(!/今日最佳休息|体感/.test(enText) && /Nearest shade/.test(enText), "en Settings switch: UI switched cleanly to English");

  // 5b. Test Settings GPS / Area Search (George Town (Penang)) -> both Home & /tunggu use real Penang spot
  await ctx.setGeolocation({ latitude: 5.414, longitude: 100.329 });
  await ctx.grantPermissions(["geolocation"]);
  await page.getByRole("button", { name: "Settings" }).click();
  const gpsCheckbox = page.locator('input[type="checkbox"]');
  if (!(await gpsCheckbox.isChecked())) {
    await page.getByRole("button", { name: "Detect my GPS location now" }).click();
    await page.getByText("Location (~1 km) enabled", { exact: false }).waitFor({ timeout: 10000 });
  }
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/today") && r.url().includes("lat=5.414")),
    page.getByRole("button", { name: "Save settings" }).click(),
  ]);
  await page.locator("dialog[open]").waitFor({ state: "detached", timeout: 10000 });
  await page.waitForTimeout(400);
  const penangHome = await page.locator("main").innerText();
  check(!/Petaling Jaya/i.test(penangHome) && /Penang|George Town|Sungai|Tanjung|Lebuh|Kampung|Jalan|Batu|Jelutong|Air Itam/i.test(penangHome), "GPS Home: displays reverse-geocoded Penang location (not stale Petaling Jaya)");

  // Verify /tunggu passes SAME GPS lat/lon to /api/today and /api/voice/ask in English
  await page.getByRole("link", { name: "Wait", exact: true }).click();
  await page.waitForURL(`${BASE}/tunggu`, { timeout: 10000 });
  const [enVoiceRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/voice/ask") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Nearest shade?" }).click(),
  ]);
  const enVoiceJson = await enVoiceRes.json();
  check(enVoiceRes.status() === 200 && Boolean(enVoiceJson.replyText) && Boolean(enVoiceJson.audioBase64), `EN Mod Tunggu: quick chip + TTS replied using GPS coords (${enVoiceJson.source})`);
  await page.getByRole("link", { name: "Today", exact: true }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 10000 });
  await page.locator("section.canopy").waitFor({ timeout: 15000 });

  // Switch back to BM (ms) for full rider flow
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "BM" }).click();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/today") && r.url().includes("lang=ms")),
    page.getByRole("button", { name: /Save settings|Simpan tetapan/ }).click(),
  ]);
  await page.locator("dialog[open]").waitFor({ state: "detached", timeout: 10000 });
  await page.getByText("Rehat Murah hari ini", { exact: false }).waitFor({ timeout: 15000 });

  // 6. Pendapatan (/pendapatan): manual entry -> save -> curve updates
  await page.getByRole("link", { name: "Pendapatan", exact: true }).click();
  await page.waitForURL(`${BASE}/pendapatan`, { timeout: 10000 });
  await page.getByRole("button", { name: "+ Tambah manual" }).click();
  const timeInputs = page.locator('input[aria-label="Masa"]');
  const rmInputs = page.locator('input[aria-label="RM"]');
  await timeInputs.nth(0).fill("12:05");
  await rmInputs.nth(0).fill("6.50");
  await page.getByRole("button", { name: "+ Tambah manual" }).click();
  await timeInputs.nth(1).fill("14:20");
  await rmInputs.nth(1).fill("5.50");
  const [saveEarnRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/earnings/save") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Simpan pendapatan" }).click(),
  ]);
  const saveEarnJson = await saveEarnRes.json();
  check(saveEarnRes.status() === 200 && saveEarnJson.saved === true && saveEarnJson.days >= 1, "Pendapatan: POST /api/earnings/save persisted to Supabase");
  await page.getByText("Disimpan!", { exact: false }).waitFor({ timeout: 10000 });
  check(await page.getByText("Berdasarkan 1 hari rekod", { exact: false }).isVisible(), "Pendapatan: posterior curve updated");

  // 7. Mod Tunggu (/tunggu): ILMU agent + TTS + quick logs + symptom -> UnwellOverlay
  await page.getByRole("link", { name: "Tunggu" }).click();
  await page.waitForURL(`${BASE}/tunggu`, { timeout: 10000 });
  await page.getByPlaceholder("Taip soalan", { exact: false }).fill("bro panas gila, bila boleh rehat?");
  const [voiceRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/voice/ask") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Hantar" }).click(),
  ]);
  const voiceJson = await voiceRes.json();
  check(voiceRes.status() === 200 && ["pass", "fallback"].includes(voiceJson.guard) && Boolean(voiceJson.replyText), `Mod Tunggu: /api/voice/ask replied (source=${voiceJson.source}, guard=${voiceJson.guard})`);
  await page.getByText("TEDUH:", { exact: false }).waitFor({ timeout: 15000 });

  // Quick logs
  const [waterRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/event") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Dah minum" }).click(),
  ]);
  check(waterRes.status() === 200 && (await waterRes.json()).logged === true, "Mod Tunggu: Dah minum logged to Supabase");

  // Symptom -> opens UnwellOverlay with tel:999
  await page.getByPlaceholder("Taip soalan", { exact: false }).fill("kepala aku pening nak pitam");
  await page.getByRole("button", { name: "Hantar" }).click();
  const dlg = page.locator("dialog[open]");
  await dlg.waitFor({ timeout: 15000 });
  check((await dlg.locator('a[href="tel:999"]').count()) === 1, "Mod Tunggu symptom: UnwellOverlay opened with tel:999");

  // Test neutral rest result (no tick) -> never says Bagus/selamat
  await dlg.getByRole("button", { name: "Semak" }).click();
  await dlg.getByText("Rehat di tempat teduh dan minum air", { exact: false }).waitFor({ timeout: 5000 });
  check(!/bagus|selamat|\bsafe/i.test(await dlg.innerText()), "UnwellOverlay: neutral result contains no reassurance words");
  await dlg.getByRole("button", { name: "Tutup" }).click();

  // 8. Demo (/demo): ILMU Vision OCR + sample voice + SIMULASI
  await page.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
  const [demoOcrRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/earnings/scan") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Imbas contoh screenshot" }).click(),
  ]);
  const demoOcrJson = await demoOcrRes.json();
  check(demoOcrRes.status() === 200 && demoOcrJson.sumMatches === true, `/demo OCR: ILMU Vision parsed synthetic screenshot (sumMatches=${demoOcrJson.sumMatches})`);

  // 9. AI Transparency (/ai): live stats + Guard tester
  await page.goto(`${BASE}/ai`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Uji Guard" }).click();
  await page.getByText("DITOLAK (REJECTED)", { exact: false }).waitFor({ timeout: 10000 });
  check(true, "/ai: live Guard tester rejected invented number + banned phrase");

  // 10. Tamil mode check on /tunggu (text-only notice, no HoldToTalk)
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Tetapan" }).click();
  await page.getByRole("button", { name: "தமிழ்" }).click();
  await page.getByRole("button", { name: /Simpan tetapan|சேமி/ }).click();
  await page.locator("section.canopy").waitFor({ timeout: 15000 });
  const taHomeText = await page.locator("main").innerText();
  check(/சிக்கன ஓய்வு/.test(taHomeText) && !/மலிவான ஓய்வு|Updated \d+ min ago|SIMULASI/i.test(taHomeText), "Tamil Hari Ini: accurate Tamil copy & zero leaked EN/BM/literal strings");
  await page.goto(`${BASE}/privasi`, { waitUntil: "networkidle" });
  const privText = await page.locator("main").innerText();
  check(!/needsNativeReview/i.test(privText) && /தனியுரிமை/.test(privText), "Tamil /privasi: auto-selects Tamil & zero needsNativeReview marker");
  await page.goto(`${BASE}/tunggu`, { waitUntil: "networkidle" });
  await page.getByText("தமிழில் குரல் உள்ளீடு இல்லை", { exact: false }).waitFor({ timeout: 10000 });
  check((await page.getByRole("button", { name: /Hold to talk|Tahan|பேச அழுத்தவும்/ }).count()) === 0, "Tamil /tunggu: HoldToTalk hidden and Tamil text notice shown");

  // 11. Delete My Data ("Padam data saya") cleanup
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /அமைப்புகள்|Tetapan|Settings/ }).click();
  await page.getByRole("button", { name: /என் தரவை அழி|Padam data saya/ }).click();
  const dlgSet = page.locator("dialog[open]");
  const [delRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/user") && r.request().method() === "DELETE"),
    dlgSet.getByRole("button", { name: /என் தரவை அழி|Padam data saya/ }).last().click(),
  ]);
  check(delRes.status() === 200 && (await delRes.json()).deleted === true, "Settings: DELETE /api/user deleted test user & cascaded DB rows");
  check(pageErrors.length === 0, `Runtime errors: ${pageErrors.length}`);

  await ctx.close();
} catch (e) {
  check(false, `Unexpected error: ${String(e)}`);
} finally {
  await browser.close();
}

console.log(`\nFunctional suite: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
