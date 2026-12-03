// Voice speed parsing parity: one parser for JSON and multipart, validated before any model call.
import { describe, expect, it } from "vitest";
import { parseSpeed, SPEED_DEFAULT, SPEED_MAX, SPEED_MIN } from "@/lib/voiceSpeed";

describe("parseSpeed (route boundary)", () => {
  it("valid values pass through", () => {
    expect(parseSpeed(1)).toBe(1);
    expect(parseSpeed(SPEED_MIN)).toBe(SPEED_MIN);
    expect(parseSpeed(SPEED_MAX)).toBe(SPEED_MAX);
    expect(parseSpeed("1.1")).toBeCloseTo(1.1);
  });

  it("out-of-range values clamp, identically for number and string forms", () => {
    expect(parseSpeed(5)).toBe(SPEED_MAX);
    expect(parseSpeed(-5)).toBe(SPEED_MIN);
    expect(parseSpeed(0)).toBe(SPEED_MIN);
    expect(parseSpeed("5")).toBe(SPEED_MAX);
    expect(parseSpeed("-5")).toBe(SPEED_MIN);
    expect(parseSpeed("0")).toBe(SPEED_MIN);
    expect(parseSpeed(0.5)).toBe(SPEED_MIN); // zero is valid finite, clamps to min
  });

  it("malformed and missing values use the safe default", () => {
    expect(parseSpeed("abc")).toBe(SPEED_DEFAULT);
    expect(parseSpeed("")).toBe(SPEED_DEFAULT);
    expect(parseSpeed(null)).toBe(SPEED_DEFAULT);
    expect(parseSpeed(undefined)).toBe(SPEED_DEFAULT);
    expect(parseSpeed(NaN)).toBe(SPEED_DEFAULT);
    expect(parseSpeed(Infinity)).toBe(SPEED_DEFAULT);
    expect(parseSpeed(true)).toBe(SPEED_DEFAULT); // wrong JSON type
    expect(parseSpeed({})).toBe(SPEED_DEFAULT);
  });

  it("JSON and multipart paths produce identical results for the same input", () => {
    const cases: unknown[] = [1, "1", 0.9, "0.9", 2, "2", "abc", "", null, undefined, NaN, true];
    for (const c of cases) {
      // multipart delivers everything as string or null; JSON as native types
      const jsonForm = parseSpeed(c);
      const multipartForm = parseSpeed(typeof c === "object" || c === undefined ? c : String(c));
      if (typeof c === "number" || typeof c === "string" || typeof c === "boolean") {
        expect(jsonForm).toBe(multipartForm);
      }
    }
  });
});
