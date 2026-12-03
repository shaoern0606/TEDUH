import { describe, expect, it } from "vitest";
import { hashToken, parseBearer, verifyDevice } from "./auth";

const HEX = "a".repeat(64);
const B64 = Buffer.alloc(32, 0xab).toString("base64url"); // 43 chars

describe("parseBearer", () => {
  it("accepts a 32-byte token as hex or base64url", () => {
    expect(parseBearer(`Bearer ${HEX}`)?.length).toBe(32);
    expect(parseBearer(`bearer ${B64}`)).toEqual(Buffer.alloc(32, 0xab));
  });
  it("rejects missing, malformed or wrong-length tokens", () => {
    expect(parseBearer(null)).toBeNull();
    expect(parseBearer(HEX)).toBeNull();
    expect(parseBearer(`Basic ${HEX}`)).toBeNull();
    expect(parseBearer(`Bearer ${"a".repeat(62)}`)).toBeNull();
    expect(parseBearer(`Bearer ${"z".repeat(64)}`)).toBeNull();
    expect(parseBearer(`Bearer ${B64.slice(1)}`)).toBeNull();
    expect(parseBearer(`Bearer ${B64}==`)).toBeNull();
  });
});

describe("hashToken", () => {
  it("is the sha256 hex of the raw 32 bytes, so both encodings of one token match", () => {
    const bytes = Buffer.alloc(32, 0);
    expect(hashToken(bytes)).toBe("66687aadf862bd776c8fc18b8e9f8e20089714856ee233b3902a591d0d5f2925");
    expect(hashToken(parseBearer(`Bearer ${"0".repeat(64)}`)!)).toBe(hashToken(parseBearer(`Bearer ${bytes.toString("base64url")}`)!));
  });
});

describe("verifyDevice (Supabase unconfigured)", () => {
  const req = (auth?: string) => new Request("http://x/api/today", { headers: auth ? { authorization: auth } : {} });
  it("returns an anonymous context instead of failing", async () => {
    await expect(verifyDevice(req())).resolves.toEqual({ kind: "anonymous", reason: "no_token" });
    await expect(verifyDevice(req("Bearer nope"))).resolves.toEqual({ kind: "anonymous", reason: "bad_token" });
    await expect(verifyDevice(req(`Bearer ${HEX}`))).resolves.toEqual({ kind: "anonymous", reason: "unconfigured" });
  });
});
