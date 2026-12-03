import { afterEach, describe, expect, it, vi } from "vitest";

async function freshClient(env: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import("./client");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("callIlmu", () => {
  it("reports unconfigured and never calls ILMU when ILMU_API_KEY is empty", async () => {
    const { callIlmu, ilmuStatus } = await freshClient({ ILMU_API_KEY: "" });
    const run = vi.fn();
    expect(ilmuStatus()).toBe("unconfigured");
    expect(await callIlmu("test", "m", run)).toEqual({ ok: false, reason: "unconfigured" });
    expect(run).not.toHaveBeenCalled();
  });

  it("trips the budget breaker once the day's estimated spend reaches ILMU_DAILY_BUDGET_RM", async () => {
    const { callIlmu } = await freshClient({ ILMU_API_KEY: "test-key", ILMU_DAILY_BUDGET_RM: "0.05" });
    const run = vi.fn(async () => ({ usage: { prompt_tokens: 5000, completion_tokens: 1000 } }));
    expect((await callIlmu("test", "m", run)).ok).toBe(true);
    expect(await callIlmu("test", "m", run)).toEqual({ ok: false, reason: "budget" });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("returns an error result instead of throwing when the call fails", async () => {
    const { callIlmu } = await freshClient({ ILMU_API_KEY: "test-key" });
    const r = await callIlmu("test", "m", async () => {
      throw new Error("boom");
    });
    expect(r).toEqual({ ok: false, reason: "error", error: "boom" });
  });
});
