// Alert line + "Kenapa?" phrasing. Server-only. Spec: docs/03 §9 (alert/explain prompts), §10 (templates).
// Code decides every number; ILMU (mini model) only rephrases. Every output passes guard(); otherwise the template is used.
import { callIlmu, logIlmu, replaceLastIlmuLog, M } from "@/lib/ilmu/client";
import { guard } from "@/lib/ilmu/guard";
import { LEVEL_LABEL, type EscalationReason, type Level } from "@/lib/risk";

export type Lang = "ms" | "en" | "zh" | "ta";
export type Phrased = { text: string; source: "ilmu" | "template" };

/** Everything a phrase may mention. Numbers outside these values are rejected by the guard. */
export type PhraseFacts = {
  level: Level | null; // null = cannot confirm current risk (data too old or missing)
  hiC: number | null;
  tempC: number | null;
  rhPct: number | null;
  escalationReason: EscalationReason | null;
  restStart: string | null; // "HH:MM"
  restEnd: string | null;
  lossRM: number | null; // expected earnings lost in the rest block; null without earnings data
  spotName: string | null;
  /** Why this rest time: min_loss_in_high = chosen inside a High window; max_hi_fallback = no High window, hottest time; null = no plan. */
  planReason: "min_loss_in_high" | "short_high_window" | "max_hi_fallback" | null;
};

export const ALERT_MAX_CHARS = 140;

const rm = (x: number) => `RM${x.toFixed(2)}`;
const r = (x: number) => String(Math.round(x));

/** OSM map results have no shade/seat/water info; the alert may only name them as map candidates. */
export function spotMention(spotName: string | null): string | null {
  return spotName && !spotName.startsWith("[osm] ") ? spotName : null;
}

const LEVEL_WORDS: Record<Level, Record<Lang, string>> = {
  low: { ms: LEVEL_LABEL.low.ms, en: LEVEL_LABEL.low.en, zh: "低风险", ta: "குறைவு" },
  caution: { ms: LEVEL_LABEL.caution.ms, en: LEVEL_LABEL.caution.en, zh: "注意防暑", ta: "கவனம்" },
  high: { ms: LEVEL_LABEL.high.ms, en: LEVEL_LABEL.high.en, zh: "高温危险", ta: "ஆபத்து" },
  very_high: { ms: LEVEL_LABEL.very_high.ms, en: LEVEL_LABEL.very_high.en, zh: "极度危险", ta: "அதி ஆபத்து" },
};

export function alertTemplate(f: PhraseFacts, lang: Lang): string {
  if (lang === "zh") {
    switch (f.level) {
      case null:
        return "无法确认当前热风险，天气数据缺失或过旧。";
      case "low":
        return "热风险低。请每小时喝水。";
      case "caution":
        return "温度升高。请常喝水，接单间隙在阴凉处休息。";
      case "very_high":
        return "极度危险。如可行请暂停户外工作，立即到阴凉处。";
      case "high": {
        if (!f.restStart) return "危险。立即寻找阴凉处并喝水。";
        const spot = spotMention(f.spotName) ?? "阴凉处";
        const head = `危险。${f.restStart} 在${spot}休息。`;
        if (f.lossRM === null) return `${head} 请立即喝水。`;
        return `${head} 约少赚 ${rm(f.lossRM)}。`;
      }
    }
  }
  if (lang === "ta") {
    switch (f.level) {
      case null:
        return "தற்போதைய வெப்ப அபாயத்தை உறுதிப்படுத்த முடியவில்லை.";
      case "low":
        return "வெப்ப அபாயம் குறைவு. மணிக்கு ஒருமுறை தண்ணீர் குடிக்கவும்.";
      case "caution":
        return "வெயில் அதிகரிக்கிறது. அடிக்கடி தண்ணீர் குடித்து நிழலில் ஓய்வெடுக்கவும்.";
      case "very_high":
        return "அதி ஆபத்து. முடிந்தால் வெளி வேலையை நிறுத்தி நிழலுக்கு செல்லவும்.";
      case "high": {
        if (!f.restStart) return "ஆபத்து. நிழலுக்கு சென்று தண்ணீர் குடிக்கவும்.";
        const spot = spotMention(f.spotName) ?? "நிழல் இடம்";
        const head = `ஆபத்து. ${f.restStart} மணிக்கு ${spot} இடத்தில் ஓய்வு.`;
        if (f.lossRM === null) return `${head} தண்ணீர் குடிக்கவும்.`;
        return `${head} சுமார் ${rm(f.lossRM)} இழப்பு.`;
      }
    }
  }
  const ms = lang === "ms";
  switch (f.level) {
    case null:
      return ms
        ? "Tidak dapat sahkan risiko haba semasa. Data cuaca tiada atau terlalu lama."
        : "Cannot confirm current heat risk. Weather data is missing or too old.";
    case "low":
      return ms ? "Risiko haba rendah. Minum air setiap jam." : "Heat risk low. Sip water every hour.";
    case "caution":
      return ms
        ? "Panas meningkat. Minum air kerap, rehat di teduh antara order."
        : "Heat building. Drink often; shade between orders.";
    case "very_high":
      return ms
        ? "BAHAYA EKSTREM. Berhenti kerja luar jika boleh. Cari teduh sekarang."
        : "VERY HIGH. Stop outdoor work if you can. Get to shade now.";
    case "high": {
      if (!f.restStart) return ms ? "BAHAYA. Cari teduh dan minum air sekarang." : "HIGH RISK. Get to shade and drink now.";
      // No High window today (max_hi_fallback): the rest is a suggestion at the hottest hour,
      // not an urgent High-window escape — wording must not imply danger timing it does not have.
      if (f.planReason === "max_hi_fallback") {
        return ms
          ? `Tiada waktu bahaya ekstrem hari ini. Jika boleh, rehat ${f.restStart} (paling panas), minum air.`
          : `No extreme heat window today. If you can, rest at ${f.restStart} (hottest time) and drink water.`;
      }
      const spot = spotMention(f.spotName) ?? (ms ? "tempat teduh" : "a shady spot");
      const head = ms ? `BAHAYA. Rehat ${f.restStart} di ${spot}.` : `HIGH RISK. Rest at ${f.restStart} at ${spot}.`;
      if (f.lossRM === null) return `${head} ${ms ? "Minum air sekarang." : "Drink now."}`;
      return `${head} ${ms ? `Rugi lebih kurang ${rm(f.lossRM)} sahaja.` : `You lose about ${rm(f.lossRM)} only.`}`;
    }
  }
}

const ESCALATION: Record<EscalationReason, Record<Lang, string>> = {
  strong_sun: {
    ms: "Matahari terik menaikkan tahap satu langkah.",
    en: "Strong sun raises the level one step.",
    zh: "因强阳光，等级上调一级。",
    ta: "கடும் வெயில் காரணமாக நிலை ஒரு படி உயர்த்தப்பட்டது.",
  },
  new_worker: {
    ms: "Anda baru bekerja, jadi tahap dinaikkan satu langkah.",
    en: "You are new on the job, so the level is one step higher.",
    zh: "因您入行未满两周，等级上调一级。",
    ta: "புதியவர் என்பதால் நிலை ஒரு படி உயர்த்தப்பட்டது.",
  },
  sun_and_new_worker: {
    ms: "Matahari terik dan anda baru bekerja, jadi tahap dinaikkan satu langkah.",
    en: "Strong sun and being new on the job raise the level one step.",
    zh: "因强阳光及您刚入行，等级上调一级。",
    ta: "கடும் வெயில் மற்றும் புதிய அனுபவம் காரணமாக நிலை உயர்த்தப்பட்டது.",
  },
};

export function explainTemplate(f: PhraseFacts, lang: Lang): string {
  if (lang === "zh") {
    if (f.level === null) return "天气数据缺失或过旧，TEDUH 无法确认当前热风险等级。请在阴凉处休息并多喝水。";
    const label = LEVEL_WORDS[f.level].zh;
    const parts: string[] = [];
    if (f.tempC !== null && f.rhPct !== null && f.hiC !== null) {
      parts.push(`气温 ${r(f.tempC)}°C、湿度 ${r(f.rhPct)}%，体感温度 ${r(f.hiC)}°C，属于${label}等级。`);
    } else parts.push(`当前等级：${label}。`);
    if (f.escalationReason) parts.push(ESCALATION[f.escalationReason].zh);
    if (f.restStart && f.restEnd) {
      const slot = `${f.restStart}–${f.restEnd}`;
      parts.push(
        f.lossRM !== null
          ? `选择 ${slot} 休息，因为这是炎热时段里您收入最低的时段，约少赚 ${rm(f.lossRM)}。`
          : `因尚无收入记录，系统在最热的 ${slot} 为您安排休息。`,
      );
    }
    return parts.join(" ");
  }
  if (lang === "ta") {
    if (f.level === null) return "வானிலை தகவல் இல்லை அல்லது பழையது. நிழலில் ஓய்வெடுத்து தண்ணீர் குடிக்கவும்.";
    const label = LEVEL_WORDS[f.level].ta;
    const parts: string[] = [];
    if (f.tempC !== null && f.rhPct !== null && f.hiC !== null) {
      parts.push(`வெப்பம் ${r(f.tempC)}°C, ஈரப்பதம் ${r(f.rhPct)}%, உணரும் வெப்பம் ${r(f.hiC)}°C (${label}).`);
    } else parts.push(`நிலை: ${label}.`);
    if (f.escalationReason) parts.push(ESCALATION[f.escalationReason].ta);
    if (f.restStart && f.restEnd) {
      const slot = `${f.restStart}–${f.restEnd}`;
      parts.push(
        f.lossRM !== null
          ? `அதிக வெப்பத்தில் குறைந்த வருமான நேரமாக ${slot} தேர்வு செய்யப்பட்டது (சுமார் ${rm(f.lossRM)} இழப்பு).`
          : `வருமான தகவல் இல்லாததால் மிக வெப்பமான ${slot} நேரம் ஓய்வாக தேர்வு செய்யப்பட்டது.`,
      );
    }
    return parts.join(" ");
  }

  const ms = lang === "ms";
  if (f.level === null) {
    return ms
      ? "Data cuaca tiada atau terlalu lama, jadi TEDUH tidak dapat sahkan tahap risiko sekarang. Rehat di teduh dan minum air jika rasa panas."
      : "Weather data is missing or too old, so TEDUH cannot confirm the risk level now. Rest in shade and drink water if you feel hot.";
  }
  const label = LEVEL_LABEL[f.level][lang];
  const parts: string[] = [];
  if (f.tempC !== null && f.rhPct !== null && f.hiC !== null) {
    parts.push(
      ms
        ? `Suhu ${r(f.tempC)}°C dengan kelembapan ${r(f.rhPct)}% terasa seperti ${r(f.hiC)}°C, tahap ${label}.`
        : `${r(f.tempC)}°C with ${r(f.rhPct)}% humidity feels like ${r(f.hiC)}°C, level ${label}.`,
    );
  } else parts.push(ms ? `Tahap ${label}.` : `Level ${label}.`);
  if (f.escalationReason) parts.push(ESCALATION[f.escalationReason][lang]);
  if (f.restStart && f.restEnd) {
    const slot = `${f.restStart}–${f.restEnd}`;
    if (f.lossRM !== null) {
      parts.push(
        ms
          ? `Rehat ${slot} dipilih kerana jualan anda paling rendah dalam waktu panas itu, rugi lebih kurang ${rm(f.lossRM)}.`
          : `Rest ${slot} was chosen because your sales are lowest in that hot window, a loss of about ${rm(f.lossRM)}.`,
      );
    } else {
      parts.push(
        ms
          ? `Rehat ${slot} dipilih pada waktu paling panas kerana belum ada data pendapatan.`
          : `Rest ${slot} was chosen at the hottest time because there is no earnings data yet.`,
      );
    }
  }
  return parts.join(" ");
}

/** Last resort if a template ever failed the guard: the level label alone has no numbers. */
function guarded(text: string, f: PhraseFacts, lang: Lang): string {
  if (guard(text, f).ok) return text;
  return f.level ? LEVEL_WORDS[f.level][lang] : alertTemplate({ ...f, level: null }, lang);
}

/**
 * Ensures ILMU replied in the requested language rather than defaulting to Malay or mixing scripts.
 * Word lists cover common function words and the vocabulary of every template reply; a single
 * hit from the wrong language (e.g. "About RM lebih kurang…") rejects the line.
 */
const MALAY_WORDS = /\b(haba|panas|rehat|lembap|minum|sikit|risiko|tahap|anda|suhu|kerana|jika|tiada|sekarang|sahaja|sejuk|lebih|kurang|rugi|masa|waktu|bila|mana|dari|sini|itu|ini|dengan|untuk|yang|akan|ada|tak|terasa|disahkan|berdekatan|terdekat|ialah|berbumbung|teduh|tempat|stesen|kedai)\b/i;
const ENGLISH_WORDS = /\b(feels like|heat risk|drink water|strong sun|because your sales|high risk|caution|rest at|about|the|is|at|you|your|now|hot|only|lose|loss|drink|water|minutes|away|nearest|spot|shade|map|stop|danger|extreme|verified)\b/i;
export function matchesLang(text: string, lang: Lang): boolean {
  const hasMalay = MALAY_WORDS.test(text);
  const hasEnglish = ENGLISH_WORDS.test(text);
  if (lang === "zh") return (text.match(/[\u4e00-\u9fff]/g)?.length ?? 0) >= 4 && !hasMalay && !hasEnglish;
  if (lang === "ta") return (text.match(/[\u0b80-\u0bff]/g)?.length ?? 0) >= 4 && !hasMalay && !hasEnglish;
  if (lang === "en") return !hasMalay && !/[\u4e00-\u9fff\u0b80-\u0bff]/.test(text);
  return !/[\u4e00-\u9fff\u0b80-\u0bff]/.test(text) && !hasEnglish;
}

const LANG_NAME: Record<Lang, string> = {
  ms: "Bahasa Melayu (casual rider tone)",
  en: "simple English",
  zh: "Simplified Chinese (简体中文)",
  ta: "simple Tamil (தமிழ்)",
};
const RULES =
  "Input is JSON. Use ONLY numbers that appear in the input; never add, round differently or invent any number. " +
  "If mentioning an RM amount, write \"lebih kurang RM<jumlah>\" — the number must come straight after RM, never \"RM lebih kurang <jumlah>\". " +
  "Lead with the level and one action; mention at most one number, never a list of readings. " +
  'Qualify RM amounts with "about" (English), "lebih kurang" (Malay), "约" (Chinese) or "சுமார்" (Tamil). ' +
  'Never say the rider is safe, "selamat", "no risk" or "tiada risiko". Never call dangerous heat low, mild or cool. No medical advice. Reply ONLY in the requested language with plain text.';
const PROMPT = {
  alert: (lang: Lang) =>
    `Write one heat alert line strictly in ${LANG_NAME[lang]} (no other language), at most ${ALERT_MAX_CHARS} characters. ${RULES}`,
  explain: (lang: Lang) =>
    `Explain strictly in ${LANG_NAME[lang]} (no other language), in 2-3 short sentences, why this heat level and this rest time were chosen. ${RULES}`,
} as const;

async function phrase(kind: "alert" | "explain", f: PhraseFacts, lang: Lang, template: string): Promise<Phrased> {
  const fallback: Phrased = { text: guarded(template, f, lang), source: "template" };
  const lvl = f.level;
  if (lvl === null) return fallback; // nothing for ILMU to phrase when the risk cannot be confirmed
  // Low risk has nothing worth rephrasing; the fixed template is safer than any model variation.
  if (lvl === "low") return fallback;
  const feature = `phrase_${kind}`;
  const res = await callIlmu(
    feature,
    M.mini,
    (c) =>
      c.chat.completions.create({
        model: M.mini,
        temperature: 0.3,
        max_tokens: kind === "alert" ? 80 : 180,
        messages: [
          { role: "system", content: PROMPT[kind](lang) },
          {
          role: "user",
          content: JSON.stringify({
            ...f,
            levelLabel: LEVEL_WORDS[lvl][lang],
            ...(f.lossRM === null
              ? {
                  lossRM:
                    "TIADA — jangan sebut sebarang jumlah RM, wang atau ringgit dalam jawapan; hanya sebut suhu, masa dan tahap",
                }
              : {}),
          }),
        },
        ],
      }),
    { lang },
  );
  if (!res.ok) return fallback;
  const text = res.value.choices[0]?.message?.content?.trim() ?? "";
  const g = guard(text, f);
  const langOk = matchesLang(text, lang);
  const tooLong = kind === "alert" && text.length > ALERT_MAX_CHARS;
  // An alert that lists several readings is a data dump, not an action. Names from the facts
  // (e.g. "Petronas SS2") may contain digits legitimately, so blank them before counting;
  // a valid alert carries a time and at most one other number (an RM amount).
  const strip = (s: string) => {
    let out = s.replace(/\b\d{1,2}:\d{2}\b/g, "T");
    for (const v of [f.spotName, f.level]) if (typeof v === "string" && v) out = out.replaceAll(v, "N");
    return out;
  };
  const numCount = (strip(text).match(/\d+(?:\.\d+)?/g) ?? []).length;
  const tooDense = kind === "alert" && numCount > 1;
  if (!g.ok || !langOk || tooLong || tooDense) {
    // One row per call: update the success row already logged by callIlmu instead of
    // inserting a second rejection row (which double-counted in /ai and /how stats).
    await replaceLastIlmuLog(feature, !g.ok ? g.reason : !langOk ? `wrong_lang:${lang}` : tooLong ? "too_long" : "too_dense");
    return fallback;
  }
  return { text, source: "ilmu" };
}

export function phraseAlert(f: PhraseFacts, lang: Lang): Promise<Phrased> {
  return phrase("alert", f, lang, alertTemplate(f, lang));
}

export function phraseExplain(f: PhraseFacts, lang: Lang): Promise<Phrased> {
  return phrase("explain", f, lang, explainTemplate(f, lang));
}
