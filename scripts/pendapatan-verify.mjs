// Pendapatan acceptance walk-through: draft/save/refresh/isolation/double-save states.
// Runs against the LIVE deployment. Prints PASS/FAIL per checklist item with evidence.
import { chromium } from "playwright";

const URL = process.env.TEDUH_URL ?? "http://localhost:3456";
let failed = false;
const check = (ok, msg, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${msg}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failed = true;
};

const results = [];

async function freshPage(browser, storageState) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState });
  const page = await ctx.newPage();
  return { ctx, page };
}

async function fillAndSave(page, entries, date) {
  await page.goto(`${URL}/pendapatan`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /add|tambah|新增|சேர்க்க/i }).first().click();
  // rows start with one row; set values
  const rows = page.locator("tbody tr");
  const n = await rows.count();
  let i = n - entries.length;
  for (const [time, amt] of entries) {
    const row = rows.nth(i);
    await row.locator("input").first().fill(time);
    await row.locator("input[type=number]").fill(String(amt));
    if (i < n - 1) i++;
    else break;
  }
  if (date) {
    await page.locator('input[type="date"]').fill(date);
  }
  await page.getByRole("button", { name: /save|simpan|保存|சேமி/i }).click();
  await page.locator('[role="status"]').first().waitFor({ timeout: 15000 });
  return (await page.locator('[role="status"]').first().innerText()).trim();
}

async function main() {
  const browser = await chromium.launch();

  // 1. First-visit empty state: purpose card + manual entry
  {
    const { ctx, page } = await freshPage(browser);
    await page.goto(`${URL}/pendapatan`, { waitUntil: "networkidle" });
    const body = await page.innerText("main");
    check(/Why save earnings|Kenapa simpan|为什么要保存|ஏன்/.test(body), "empty state explains purpose");
    check(/Add.*row|Tambah|新增|சேர்/i.test(body), "manual entry path visible with no data");
    await ctx.close();
  }

  // 2. Draft disappears on refresh
  {
    const { ctx, page } = await freshPage(browser);
    await page.goto(`${URL}/pendapatan`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /add|tambah/i }).first().click();
    const row = page.locator("tbody tr").first();
    await row.locator("input").first().fill("1205");
    check((await row.locator("input").first().inputValue()) === "12:05", "time auto-format 1205 -> 12:05");
    await page.reload({ waitUntil: "networkidle" });
    const rowCount = await page.locator("tbody tr").count();
    check(rowCount === 0, "draft cleared after refresh", `rows=${rowCount}`);
    await ctx.close();
  }

  // 3. Save -> honest status -> refresh keeps data
  {
    const { ctx, page } = await freshPage(browser);
    const notice = await fillAndSave(page, [["1210", 6.2]], null);
    const isSynced = notice.includes("anonymous account") || notice.includes("pelayar di pelayan") || notice.includes("服务器") || notice.includes("சேவையக");
    const isLocal = notice.includes("device only") || notice.includes("peranti ini") || notice.includes("仅保存") || notice.includes("சாதனத்தில்");
    check(isSynced || isLocal, "save status distinguishes synced vs device-local", notice.slice(0, 60));
    results.push({ saveNotice: notice });
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const body = await page.innerText("main");
    check(/Recorded order income|Pendapatan order|已记录的订单|பதிவு செய்ய/.test(body), "curve shows recorded income after refresh");
    const bars = await page.locator("div.bg-teduh").count();
    check(bars > 0, "saved data persists after refresh (bar rendered)", `bars=${bars}`);
    await ctx.close();
  }

  // 4. Two identities cannot see each other's data
  {
    const { ctx: cA, page: pA } = await freshPage(browser); // identity A saves
    await fillAndSave(pA, [["1215", 7.5]], null);
    await cA.close();
    const { ctx: cB, page: pB } = await freshPage(browser); // identity B fresh
    await pB.goto(`${URL}/pendapatan`, { waitUntil: "networkidle" });
    await pB.waitForTimeout(1500);
    const barsB = await pB.locator("div.bg-teduh").count();
    check(barsB === 0, "second browser identity sees none of first identity's data", `bars=${barsB}`);
    const bodyB = await pB.innerText("main");
    check(/No records yet|Belum ada rekod|暂无记录|பதிவுகள் இல்லை/.test(bodyB), "second identity gets the empty state");
    await cB.close();
  }

  // 5. Double-click save does not double amounts
  {
    const { ctx, page } = await freshPage(browser);
    await page.goto(`${URL}/pendapatan`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /add|tambah/i }).first().click();
    const row = page.locator("tbody tr").first();
    await row.locator("input").first().fill("1230");
    await row.locator("input[type=number]").fill("10");
    const saveBtn = page.getByRole("button", { name: /save|simpan/i });
    await saveBtn.dblclick();
    await page.locator('[role="status"]').first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(2000);
    const labels = await page.locator("span.text-\\[10px\\]").allInnerTexts();
    const values = labels.map((x) => parseFloat(x.replace(/[^\d.]/g, ""))).filter((x) => !isNaN(x));
    check(values.length > 0 && Math.max(...values) <= 10, "double-click save does not accumulate", JSON.stringify(values));
    await ctx.close();
  }

  await browser.close();
  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
