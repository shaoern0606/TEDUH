// ILMU TTS wrapper. Server-only. Passes ILMU extensions (language, pronunciation_dictionary) as extra body fields.
import { callIlmu, M } from "@/lib/ilmu/client";

export async function speakText(
  text: string,
  lang: string = "ms",
  voice: "voice_1" | "voice_2" = "voice_1",
  speed: number = 1.0,
): Promise<string | null> {
  if (!text.trim()) return null;
  const clampedSpeed = Math.min(1.2, Math.max(0.8, speed));
  const res = await callIlmu(
    "tts",
    M.tts,
    (c) =>
      c.audio.speech.create({
        model: M.tts,
        input: text.slice(0, 600),
        voice,
        response_format: "mp3",
        speed: clampedSpeed,
        ...({
          language: lang === "en" || lang === "zh" || lang === "ms" ? lang : "auto",
          pronunciation_dictionary: { TEDUH: "teh-duh", RM: "ringgit" },
        } as object),
      } as never),
    { lang },
  );
  if (!res.ok) return null;
  try {
    return Buffer.from(await res.value.arrayBuffer()).toString("base64");
  } catch {
    return null;
  }
}
