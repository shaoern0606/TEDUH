import { describe, expect, it } from "vitest";
import { checkRateLimit } from "./ratelimit";

describe("rate limiter", () => {
  it("allows up to limit calls per window and blocks above it", () => {
    const t0 = 1_700_000_000_000;
    const key = "scan:test-device-1";
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit(key, 3, 60_000, t0 + i * 100)).toBe(true);
    }
    expect(checkRateLimit(key, 3, 60_000, t0 + 500)).toBe(false);
    // Allows again once the window expires
    expect(checkRateLimit(key, 3, 60_000, t0 + 61_000)).toBe(true);
  });
});
