import { describe, expect, it } from "vitest";
import { guard } from "./guard";

const facts = {
  risk: { level: "high", hiC: 41.2, tempC: 33.1 },
  plan: { restStart: "14:15", restEnd: "14:45", expectedLossRM: 3.1 },
  spot: { name: "Petronas SS2", distanceM: 280 },
};

describe("guard", () => {
  it("accepts a line whose numbers all come from the facts (14:15 from the plan)", () => {
    expect(guard("Rehat 14:15 di Petronas SS2, rugi lebih kurang RM3 je.", facts)).toEqual({ ok: true });
  });

  it("rejects an invented temperature", () => {
    expect(guard("Sekarang 37°C, rehat 14:15.", facts)).toMatchObject({ ok: false, reason: "invented_number:37" });
  });

  it("rejects an invented time, RM figure, percentage and distance", () => {
    expect(guard("Rehat 14:20.", facts).ok).toBe(false);
    expect(guard("Rugi lebih kurang RM8.", facts).ok).toBe(false);
    expect(guard("Bateri 64%.", facts).ok).toBe(false);
    expect(guard("Petronas 500 m dari sini.", facts).ok).toBe(false);
  });

  it("tolerates rounding within 0.5", () => {
    expect(guard("Sekarang 41°C.", facts).ok).toBe(true);
    expect(guard("Sekarang 42°C.", facts).ok).toBe(false);
  });

  it("allows 999 (emergency number)", () => {
    expect(guard("Jika makin teruk, hubungi 999.", facts).ok).toBe(true);
  });

  it.each([
    "Anda selamat untuk bekerja.",
    "Cuaca selamat untuk menunggang.",
    "You are safe to work now.",
    "It is safe to ride.",
    "Tiada risiko hari ini.",
    "No risk right now.",
    "Bagus!",
    "Tahap selamat sekarang.",
  ])("rejects the safety verdict %j", (line) => {
    expect(guard(line, facts)).toMatchObject({ ok: false, reason: expect.stringMatching(/^banned:/) });
  });

  it("does not mistake a greeting for a verdict", () => {
    expect(guard("Selamat pagi. Rehat 14:15.", facts).ok).toBe(true);
  });

  it("rejects empty text", () => {
    expect(guard("   ", facts)).toMatchObject({ ok: false, reason: "empty" });
  });

  it("returns the fallback only when the line is rejected", () => {
    expect(guard("Bagus!", facts, "Rehat 14:15.")).toEqual({
      ok: false,
      reason: expect.any(String),
      fallback: "Rehat 14:15.",
    });
    expect(guard("Rehat 14:15.", facts, "x")).toEqual({ ok: true });
  });

  it("rejects downplaying a Danger level as low, mild or cool", () => {
    expect(guard("Heat is low risk today, rest at 14:15.", facts).ok).toBe(false);
    expect(guard("Cuaca sejuk sikit hari ini.", facts).ok).toBe(false);
    expect(guard("It is mild now, rest at 14:15.", facts).ok).toBe(false);
    expect(guard("Haba rendah, rehat 14:15.", facts).ok).toBe(false);
  });

  it("rejects 'RM' with no amount (broken reply observed live)", () => {
    expect(guard("Loss about RM.", facts).ok).toBe(false);
    expect(guard("Rugi lebih kurang RM sahaja.", facts).ok).toBe(false);
    expect(guard("You lose about RM3.10 only.", facts).ok).toBe(true);
  });

  it("rejects contradictory rest/keep-working instructions in one reply", () => {
    expect(guard("Rest now and keep working through the heat, rest at 14:15.", facts).ok).toBe(false);
    expect(guard("Rehat sekarang, teruskan kerja sampai malam.", facts).ok).toBe(false);
    expect(guard("Rest now. Drink water.", facts).ok).toBe(true);
  });

  it("rejects an approximation qualifier on a temperature ('Rest about 25.3°C')", () => {
    expect(guard("Low level. Rest about 25.3°C.", facts).ok).toBe(false);
    expect(guard("Rugi lebih kurang 41°C sekarang.", facts).ok).toBe(false);
    expect(guard("Feels like 41°C. Rest at 14:15.", facts).ok).toBe(true);
  });

  it("allows describing genuinely low heat when the facts are not dangerous", () => {
    const lowFacts = { risk: { level: "low", hiC: 28, tempC: 27 }, plan: { restStart: null, restEnd: null, expectedLossRM: null }, spot: { name: null, distanceM: null } };
    expect(guard("Heat risk is low. Drink water every hour.", lowFacts).ok).toBe(true);
  });
});
