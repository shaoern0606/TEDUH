import { describe, expect, it } from "vitest";
import { STRINGS, t } from "@/lib/i18n";
import { SYMPTOMS, unwellResult, type UnwellResult } from "@/lib/unwell";

function texts(r: UnwellResult): string[] {
  const keys = r.kind === "urgent" ? [r.title, r.body, ...r.steps] : [r.body];
  return keys.flatMap((k) => [STRINGS.ms[k], STRINGS.en[k]]);
}

describe("unwellResult", () => {
  it("any single symptom is urgent and tells the worker to call 999", () => {
    for (const s of SYMPTOMS) {
      const r = unwellResult([s]);
      expect(r.kind).toBe("urgent");
      if (r.kind === "urgent") expect(t(r.body)).toContain("999");
    }
    expect(unwellResult([...SYMPTOMS]).kind).toBe("urgent");
  });
  it("no symptom gives rest advice that still points to 999", () => {
    const r = unwellResult([]);
    expect(r).toEqual({ kind: "rest", body: "restAdvice" });
    expect(t(r.body)).toContain("999");
  });
  it("never reassures: no Bagus, selamat or safe in any result", () => {
    for (const r of [unwellResult([]), unwellResult(["symFaint"])]) {
      for (const s of texts(r)) expect(s.toLowerCase()).not.toMatch(/bagus|selamat|\bsafe/);
    }
  });
});
