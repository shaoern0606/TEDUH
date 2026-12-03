// Body of POST /api/device. Pure; the route adds the Bearer token check and the upsert.
import { z } from "zod";

const DeviceBody = z.object({ lang: z.enum(["ms", "en", "zh", "ta"]) }).strict();
export type DeviceBody = z.infer<typeof DeviceBody>;

export function parseDeviceBody(body: unknown): DeviceBody | null {
  const r = DeviceBody.safeParse(body);
  return r.success ? r.data : null;
}
