import { beforeEach, describe, expect, it, vi } from "vitest";

const callIlmu = vi.fn();
vi.mock("@/lib/ilmu/client", () => ({
  M: { mini: "ilmu-mini-test" },
  callIlmu: (...a: unknown[]) => callIlmu(...a),
  logIlmu: vi.fn(async () => {}),
  replaceLastIlmuLog: vi.fn(async () => {}),
}));

import { guard } from "./guard";
import { alertTemplate, explainTemplate, matchesLang, phraseAlert, phraseExplain, type PhraseFacts } from "./phrase";

const high: PhraseFacts = {
  level: "high",
  hiC: 41.2,
  tempC: 33.1,
  rhPct: 62,
  escalationReason: null,
  restStart: "14:15",
  restEnd: "14:45",
  lossRM: 1.5,
  spotName: "Petronas SS2",
  planReason: "min_loss_in_high",
};

const reply = (text: string) => ({ ok: true, latency_ms: 5, value: { choices: [{ message: { content: text } }] } });

beforeEach(() => callIlmu.mockReset());

describe("alertTemplate", () => {
  it("matches the mockup line for High with a plan, spot and loss", () => {
    expect(alertTemplate(high, "ms")).toBe("BAHAYA. Rehat 14:15 di Petronas SS2. Rugi lebih kurang RM1.50 sahaja.");
    expect(alertTemplate(high, "en")).toBe("HIGH RISK. Rest at 14:15 at Petronas SS2. You lose about RM1.50 only.");
  });
  it("drops the spot and the loss when they are unknown", () => {
    expect(alertTemplate({ ...high, spotName: null, lossRM: null }, "ms")).toBe("BAHAYA. Rehat 14:15 di tempat teduh. Minum air sekarang.");
  });
  it("uses the docs/03 §10 lines for the other levels", () => {
    expect(alertTemplate({ ...high, level: "low" }, "ms")).toBe("Risiko haba rendah. Minum air setiap jam.");
    expect(alertTemplate({ ...high, level: "caution" }, "en")).toBe("Heat building. Drink often; shade between orders.");
    expect(alertTemplate({ ...high, level: "very_high" }, "ms")).toBe(
      "BAHAYA EKSTREM. Berhenti kerja luar jika boleh. Cari teduh sekarang.",
    );
  });
  it("says it cannot confirm the risk when there is no level", () => {
    expect(alertTemplate({ ...high, level: null }, "ms")).toBe("Tidak dapat sahkan risiko haba semasa. Data cuaca tiada atau terlalu lama.");
  });
  it("every template passes the guard and never calls a level safe", () => {
    for (const level of ["low", "caution", "high", "very_high", null] as const) {
      for (const lang of ["ms", "en", "zh", "ta"] as const) {
        const f = { ...high, level };
        for (const t of [alertTemplate(f, lang), explainTemplate(f, lang)]) {
          expect(guard(t, f)).toEqual({ ok: true });
          expect(t).not.toMatch(/selamat|safe/i);
        }
      }
    }
  });
});

describe("explainTemplate", () => {
  it("explains the feel-like temperature and why the rest slot was chosen", () => {
    expect(explainTemplate(high, "ms")).toBe(
      "Suhu 33°C dengan kelembapan 62% terasa seperti 41°C, tahap Bahaya. " +
        "Rehat 14:15–14:45 dipilih kerana jualan anda paling rendah dalam waktu panas itu, rugi lebih kurang RM1.50.",
    );
  });
  it("says the slot is the hottest when there is no earnings data", () => {
    expect(explainTemplate({ ...high, lossRM: null }, "en")).toContain("hottest time because there is no earnings data yet");
  });
});

describe("phraseAlert / phraseExplain", () => {
  it("uses the template with no ILMU key", async () => {
    callIlmu.mockResolvedValue({ ok: false, reason: "unconfigured" });
    await expect(phraseAlert(high, "ms")).resolves.toEqual({ text: alertTemplate(high, "ms"), source: "template" });
    await expect(phraseExplain(high, "en")).resolves.toEqual({ text: explainTemplate(high, "en"), source: "template" });
  });

  it("uses the ILMU line when it passes the guard", async () => {
    callIlmu.mockResolvedValue(reply("Bro, panas teruk. Rehat 14:15 di Petronas SS2, rugi lebih kurang RM1.50 je."));
    const r = await phraseAlert(high, "ms");
    expect(r).toEqual({ text: "Bro, panas teruk. Rehat 14:15 di Petronas SS2, rugi lebih kurang RM1.50 je.", source: "ilmu" });
    expect(callIlmu.mock.calls[0][1]).toBe("ilmu-mini-test");
  });

  it("falls back to the template when ILMU invents a number", async () => {
    callIlmu.mockResolvedValue(reply("Rehat 14:15, rugi RM9 sahaja."));
    await expect(phraseAlert(high, "ms")).resolves.toEqual({ text: alertTemplate(high, "ms"), source: "template" });
  });

  it("falls back to the template when ILMU gives a safety verdict", async () => {
    callIlmu.mockResolvedValue(reply("Selamat untuk bekerja sekarang."));
    await expect(phraseAlert(high, "ms")).resolves.toMatchObject({ source: "template" });
  });

  it("falls back when the alert is longer than 140 characters or empty", async () => {
    callIlmu.mockResolvedValue(reply(`Rehat 14:15. ${"panas ".repeat(30)}`));
    await expect(phraseAlert(high, "ms")).resolves.toMatchObject({ source: "template" });
    callIlmu.mockResolvedValue(reply("   "));
    await expect(phraseAlert(high, "ms")).resolves.toMatchObject({ source: "template" });
  });

  it("falls back to the template when ILMU answers in the wrong language", async () => {
    callIlmu.mockResolvedValue(reply("Haba rendah sikit, 41.2°C, rehat 14:15."));
    await expect(phraseAlert(high, "zh")).resolves.toEqual({ text: alertTemplate(high, "zh"), source: "template" });
    await expect(phraseAlert(high, "en")).resolves.toEqual({ text: alertTemplate(high, "en"), source: "template" });
  });

  it("falls back to the template when ILMU mixes English into a Malay reply", async () => {
    // the exact mixed line a live judge observed: "About RM lebih kurang risiko..."
    callIlmu.mockResolvedValue(reply("About RM lebih kurang risiko hilang tenaga, rehat 14:15."));
    await expect(phraseAlert(high, "ms")).resolves.toEqual({ text: alertTemplate(high, "ms"), source: "template" });
  });

  it("falls back when the alert dumps multiple readings instead of one action", async () => {
    // the exact lab-report shape observed live: level + temp + humidity + hiC
    callIlmu.mockResolvedValue(reply("Heat alert: Low level, 24.3°C, 92% humidity, about 25.2°C hiC."));
    await expect(phraseAlert(high, "en")).resolves.toMatchObject({ source: "template" });
  });

  it("matchesLang rejects cross-language function words both ways", () => {
    expect(matchesLang("About RM lebih kurang risiko hilang tenaga.", "ms")).toBe(false);
    expect(matchesLang("Rehat sekarang kerana panas.", "en")).toBe(false);
    expect(matchesLang("Rehat sekarang kerana panas.", "ms")).toBe(true);
    expect(matchesLang("Rest now because it is hot.", "en")).toBe(true);
  });

  it("max_hi_fallback alert says 'no extreme heat window', not BAHAYA urgency", () => {
    const f = { ...high, planReason: "max_hi_fallback" as const };
    expect(alertTemplate(f, "ms")).toMatch(/^Tiada waktu bahaya ekstrem hari ini/);
    expect(alertTemplate(f, "ms")).not.toMatch(/^BAHAYA/);
    expect(alertTemplate(f, "en")).toMatch(/^No extreme heat window today/);
    // and the in-window reason keeps the urgent form
    expect(alertTemplate(high, "ms")).toMatch(/^BAHAYA/);
  });

  it("does not name an OSM spot as the rest place in the alert", () => {
    const f = { ...high, spotName: "[osm] Petronas SS2" };
    expect(alertTemplate(f, "ms")).toBe("BAHAYA. Rehat 14:15 di tempat teduh. Rugi lebih kurang RM1.50 sahaja.");
    expect(alertTemplate(f, "en")).toBe("HIGH RISK. Rest at 14:15 at a shady spot. You lose about RM1.50 only.");
  });

  it("never calls ILMU when the level cannot be confirmed", async () => {
    await expect(phraseAlert({ ...high, level: null }, "ms")).resolves.toMatchObject({ source: "template" });
    expect(callIlmu).not.toHaveBeenCalled();
  });

  it("never calls ILMU for Low level; the fixed template is the alert", async () => {
    await expect(phraseAlert({ ...high, level: "low" }, "en")).resolves.toMatchObject({ source: "template" });
    expect(callIlmu).not.toHaveBeenCalled();
  });
});
