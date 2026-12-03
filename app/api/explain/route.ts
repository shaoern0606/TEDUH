// POST /api/explain — on-demand Kenapa? explanation via ILMU Mini + guard + template fallback.
import { phraseExplain, type Lang, type PhraseFacts } from "@/lib/ilmu/phrase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { facts?: PhraseFacts; lang?: Lang } | null;
  if (!body || !body.facts || typeof body.facts !== "object") {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const lang: Lang = body.lang === "en" || body.lang === "zh" || body.lang === "ta" ? body.lang : "ms";
  const res = await phraseExplain(body.facts, lang);
  return Response.json(res);
}
