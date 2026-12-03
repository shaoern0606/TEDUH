import { describe, expect, it } from "vitest";
import { parseDeviceBody } from "@/lib/device";

describe("parseDeviceBody", () => {
  it.each(["ms", "en", "zh", "ta"])("accepts lang %s", (lang) => {
    expect(parseDeviceBody({ lang })).toEqual({ lang });
  });
  it.each([null, "ms", {}, { lang: "fr" }, { lang: "ms", phone: "012" }])("rejects %j", (body) => {
    expect(parseDeviceBody(body)).toBeNull();
  });
});
