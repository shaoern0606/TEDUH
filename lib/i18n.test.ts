import { describe, expect, it } from "vitest";
import { STRINGS, t } from "@/lib/i18n";

describe("t", () => {
  it("defaults to Bahasa Melayu and fills {placeholders}", () => {
    expect(t("updatedAgo", { n: 3 })).toBe("Dikemas kini 3 min lalu");
    expect(t("updatedAgo", { n: 3 }, "en")).toBe("Updated 3 min ago");
    expect(t("updatedAgo", { n: 3 }, "zh")).toBe("3 分钟前更新");
    expect(t("updatedAgo", { n: 3 }, "ta")).toBe("3 நிமி முன்பு புதுப்பிக்கப்பட்டது");
  });
  it("has every key in all four languages", () => {
    const base = Object.keys(STRINGS.ms).sort();
    expect(Object.keys(STRINGS.en).sort()).toEqual(base);
    expect(Object.keys(STRINGS.zh).sort()).toEqual(base);
    expect(Object.keys(STRINGS.ta).sort()).toEqual(base);
  });
  it("never calls a level safe", () => {
    const all = Object.values(STRINGS).flatMap((d) => Object.values(d)).join(" ").toLowerCase();
    expect(all).not.toMatch(/\bselamat\b|\bsafe\b/);
  });
});
