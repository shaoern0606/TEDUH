import { describe, expect, it } from "vitest";
import { apiLang, DEFAULT_PREFS, parsePrefs } from "@/lib/prefs";

const ok = { ...DEFAULT_PREFS, area: "Shah Alam" };
const raw = (o: unknown) => JSON.stringify(o);

describe("parsePrefs", () => {
  it("accepts a complete valid record", () => {
    expect(parsePrefs(raw(ok))).toEqual(ok);
  });
  it("defaults are 10:00-21:00, 30 min rest, Malay", () => {
    expect(DEFAULT_PREFS).toMatchObject({ shiftStart: "10:00", shiftEnd: "21:00", restMin: 30, lang: "en" });
    expect(parsePrefs(raw(DEFAULT_PREFS))).toEqual(DEFAULT_PREFS);
  });
  it("returns null for missing, bad JSON or non-objects", () => {
    expect(parsePrefs(null)).toBeNull();
    expect(parsePrefs("{not json")).toBeNull();
    expect(parsePrefs("[]")).toBeNull();
    expect(parsePrefs("null")).toBeNull();
  });
  it.each([
    ["lang", "fr"],
    ["shiftStart", "25:00"],
    ["shiftEnd", "9:00"],
    ["restMin", 25],
    ["experience", "veteran"],
    ["voice", "robot"],
    ["useGps", "yes"],
    ["notify", 1],
    ["area", 42],
    ["area", "   "],
  ])("rejects bad %s = %j", (k, v) => {
    expect(parsePrefs(raw({ ...ok, [k]: v }))).toBeNull();
  });
  it("rejects a record missing a field", () => {
    const { voice: _v, ...rest } = ok;
    expect(parsePrefs(raw(rest))).toBeNull();
  });
  it("trims the area name", () => {
    expect(parsePrefs(raw({ ...ok, area: "  Klang " }))?.area).toBe("Klang");
  });
});

describe("apiLang", () => {
  it("keeps ms, en, zh and ta", () => {
    expect(apiLang("ms")).toBe("ms");
    expect(apiLang("en")).toBe("en");
    expect(apiLang("zh")).toBe("zh");
    expect(apiLang("ta")).toBe("ta");
  });
});
