import { describe, expect, it } from "vitest";
import { parseUserPatch, toDbUser } from "./user";

describe("user payload", () => {
  it("accepts valid rider settings and maps them to Supabase schema values", () => {
    const p = parseUserPatch({
      lang: "zh",
      experience: "exp",
      lat: 3.11,
      lon: 101.62,
      shiftStart: "09:30",
      shiftEnd: "20:30",
      restMin: 20,
      voice: "male",
    });
    expect(p).not.toBeNull();
    expect(toDbUser("abc123", p!)).toEqual({
      token_hash: "abc123",
      language: "zh",
      experience_band: "veteran",
      grid: "3.11_101.62",
      shift_start: "09:30",
      shift_end: "20:30",
      rest_min: 20,
      voice: "voice_2",
    });
  });

  it("rejects invalid shift order or rest length", () => {
    expect(parseUserPatch({ lang: "ms", experience: "new", shiftStart: "21:00", shiftEnd: "10:00", restMin: 30, voice: "female" })).toBeNull();
    expect(parseUserPatch({ lang: "ms", experience: "new", shiftStart: "10:00", shiftEnd: "21:00", restMin: 45, voice: "female" })).toBeNull();
  });
});
