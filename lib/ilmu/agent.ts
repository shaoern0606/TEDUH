// Voice tool-calling agent (ilmu-v3.1). Max 3 tool rounds, strictly guarded, deterministic fallback.
import type OpenAI from "openai";
import { callIlmu, getIlmu, logIlmu, M } from "@/lib/ilmu/client";
import { guard } from "@/lib/ilmu/guard";
import { matchesLang } from "@/lib/ilmu/phrase";
import { loadPrompt } from "@/lib/prompts";
import { detectSymptom, keywordFallback, type VoiceReply } from "./fallback";
import { runAgentTool, TOOLS, type ToolContext, type ToolTraceItem } from "./tools";

const FALLBACK_AGENT_PROMPT = `You are TEDUH, a heat-safety helper for Malaysian delivery riders. Reply ONLY in {lang}, in 1-2 short spoken sentences, friendly rider tone.
Language rule: write in the requested language; casual Malay (BM) may naturally use borrowed words such as "level" and "rest". If the reply is English, do not mix in Malay phrases such as "lebih kurang", "panas". If the reply is Malay, do not mix in full English sentences — single common words (level, rest) are fine. Numbers and "RM" are allowed in every language.
Always call tools before stating any heat level, time, distance or ringgit amount. Use ONLY numbers returned by tools.
Never say the rider is "safe" or "selamat" or "not safe". Never give medical advice.
Never describe dangerous heat (Danger / Extreme Danger level) as low, mild, cool or "not hot".
If the rider mentions any symptom (dizzy, pening, nak pitam, muntah, sakit kepala, 头晕, மயக்கம், confused), call open_unwell and tell them to press 999 if it is serious.
If asked "safe or not?" or "selamat ke?", give the current level and one action instead.
For RM amounts, always qualify with "about" (EN), "lebih kurang" (BM), "约" (ZH), or "சுமார்" (TA) — and in BM/EN put the number immediately after RM ("lebih kurang RM3.10"), never between the qualifier and RM ("RM lebih kurang 3"). Only mention an RM amount if a tool actually returned one.
When find_spot returns a result, ALWAYS name it with its distance — never reply "no spots found" while a result exists. If tier is "verified", call it a verified shade spot. If tier is "osm", call it a nearby place on the map TEDUH has not checked for shade. Only say no spot was found when the tool returns spot: null, and then suggest a petrol station or covered shop.`;

const LANG_LABEL: Record<ToolContext["lang"], string> = {
  ms: "Bahasa Melayu (casual rider tone)",
  en: "simple English",
  zh: "Simplified Chinese (简体中文)",
  ta: "simple Tamil (தமிழ் only)",
};

export async function answerVoiceQuestion(transcript: string, ctx: ToolContext): Promise<VoiceReply> {
  // Hard safety guarantee: symptom keywords ALWAYS trigger open_unwell immediately.
  if (detectSymptom(transcript)) {
    return keywordFallback(transcript, ctx.today, ctx.lang);
  }

  if (!getIlmu()) {
    return keywordFallback(transcript, ctx.today, ctx.lang);
  }

  const sysPrompt = loadPrompt("agent.v1.md", FALLBACK_AGENT_PROMPT).replace("{lang}", LANG_LABEL[ctx.lang]);
  const msgs: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: sysPrompt },
    { role: "user", content: transcript },
  ];
  const facts: unknown[] = [];
  const trace: ToolTraceItem[] = [];
  let openUnwell = false;
  let logged: "rest" | "water" | undefined;

  for (let round = 0; round < 3; round++) {
    const res = await callIlmu(
      "voice_agent",
      M.agent,
      (c) =>
        c.chat.completions.create({
          model: M.agent,
          messages: msgs,
          tools: TOOLS as unknown as OpenAI.Chat.ChatCompletionTool[],
          tool_choice: "auto",
          max_tokens: 300,
          temperature: 0.3,
        }),
      { lang: ctx.lang },
    );
    if (!res.ok) return keywordFallback(transcript, ctx.today, ctx.lang);

    const msg = res.value.choices[0]?.message;
    if (!msg) return keywordFallback(transcript, ctx.today, ctx.lang);

    if (!msg.tool_calls?.length) {
      const reply = msg.content?.trim() ?? "";
      const g = guard(reply, facts);
      const langOk = matchesLang(reply, ctx.lang);
      if (g.ok && langOk) {
        return { text: reply, toolTrace: trace, guard: "pass", openUnwell, logged, source: "ilmu" };
      }
      await logIlmu({
        feature: "voice_agent",
        model: M.agent,
        latency_ms: res.latency_ms,
        fallback: true,
        guard_reason: !g.ok ? g.reason : `wrong_lang:${ctx.lang}`,
        lang: ctx.lang,
      });
      const fb = keywordFallback(transcript, ctx.today, ctx.lang);
      return { ...fb, toolTrace: trace.length ? trace : fb.toolTrace, guard: "fallback" };
    }

    msgs.push(msg);
    for (const tc of msg.tool_calls) {
      if (tc.type !== "function") continue;
      const t0 = Date.now();
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = JSON.parse(tc.function.arguments || "{}") as Record<string, unknown>;
      } catch { /* empty */ }
      const r = await runAgentTool(tc.function.name, parsedArgs, ctx);
      if (r.openUnwell) openUnwell = true;
      if (r.logged) logged = r.logged;
      facts.push(r.out);
      trace.push({ tool: tc.function.name, args: parsedArgs, ms: Date.now() - t0 });
      msgs.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(r.out) });
    }
  }

  const fb = keywordFallback(transcript, ctx.today, ctx.lang);
  return { ...fb, toolTrace: trace.length ? trace : fb.toolTrace, guard: "fallback" };
}
