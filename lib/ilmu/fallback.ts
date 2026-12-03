// Deterministic keyword router & template replies for Mod Tunggu when ILMU is unavailable or guard rejects.
import { LEVEL_LABEL } from "@/lib/risk";
import type { TodayPayload } from "@/lib/today";
import type { ToolTraceItem } from "./tools";

export type FallbackLang = "ms" | "en" | "zh" | "ta";

const SYMPTOM_RE = /\b(pening|pitam|pengsan|muntah|loya|lemah|kejang|sakit kepala|kepala berat|keliru|dizzy|faint|vomit|headache|confused|nausea|cramp|weak)\b|头晕|恶心|想吐|晕倒|抽筋|மயக்கம்|வாந்தி/i;

export function detectSymptom(text: string): boolean {
  return SYMPTOM_RE.test(text);
}

export type VoiceReply = {
  text: string;
  toolTrace: ToolTraceItem[];
  guard: "pass" | "fallback";
  openUnwell: boolean;
  logged?: "rest" | "water";
  source: "ilmu" | "template";
};

export function keywordFallback(transcript: string, today: TodayPayload, lang: FallbackLang = "ms"): VoiceReply {
  const en = lang === "en";
  const zh = lang === "zh";
  const ta = lang === "ta";
  const q = transcript.toLowerCase();
  const r = today.risk;
  const lvl = r.level
    ? zh
      ? ({ low: "低风险", caution: "注意防暑", high: "高温危险", very_high: "极度危险" } as const)[r.level]
      : ta
        ? ({ low: "குறைவு", caution: "கவனம்", high: "ஆபத்து", very_high: "அதி ஆபத்து" } as const)[r.level]
        : LEVEL_LABEL[r.level][en ? "en" : "ms"]
    : en
      ? "unknown"
      : zh
        ? "未知"
        : ta
          ? "தெரியவில்லை"
          : "tidak pasti";
  const hi = r.hiC !== null ? `${Math.round(r.hiC)}°C` : "";

  if (detectSymptom(transcript)) {
    return {
      text: en
        ? "I am opening the unwell screen now. Call 999 if you feel dizzy or faint, and move to shade."
        : zh
          ? "正在为您打开不适求助页面。如感到头晕或快晕倒请立即拨打 999，并移至阴凉处。"
          : ta
            ? "உடல்நல அவசர திரையை திறக்கிறேன். மயக்கம் இருந்தால் 999 அழைத்து நிழலுக்கு செல்லவும்."
            : "Saya buka skrin tak sihat sekarang. Hubungi 999 jika pening teruk atau nak pengsan, dan pindah ke teduh.",
      toolTrace: [{ tool: "open_unwell", ms: 1 }],
      guard: "pass",
      openUnwell: true,
      source: "template",
    };
  }

  if (/\b(minum|air|water|drink|dahaga|thirsty)\b|喝水|தண்ணீர்/i.test(q)) {
    return {
      text: en
        ? "Water logged. Keep sipping water and rest in shade when needed."
        : zh
          ? "已记录喝水。请继续补充水分，必要时到阴凉处休息。"
          : ta
            ? "தண்ணீர் பதிவு செய்யப்பட்டது. தொடர்ந்து தண்ணீர் குடித்து நிழலில் ஓய்வெடுக்கவும்."
            : "Air dicatat. Teruskan minum air dan cari teduh bila panas.",
      toolTrace: [{ tool: "log_event", args: { type: "water" }, ms: 1 }],
      guard: "pass",
      openUnwell: false,
      logged: "water",
      source: "template",
    };
  }

  if (/\b(dah rehat|sudah rehat|rested)\b|已休息|ஓய்வு/i.test(q)) {
    return {
      text: en
        ? "Rest logged. Drink water before riding again."
        : zh
          ? "已记录休息。继续接单前请先喝水。"
          : ta
            ? "ஓய்வு பதிவு செய்யப்பட்டது. மீண்டும் ஓட்டுவதற்கு முன் தண்ணீர் குடிக்கவும்."
            : "Rehat dicatat. Minum air sebelum mula menunggang semula.",
      toolTrace: [{ tool: "log_event", args: { type: "rest" }, ms: 1 }],
      guard: "pass",
      openUnwell: false,
      logged: "rest",
      source: "template",
    };
  }

  if (/\b(teduh|spot|shade|mana|tempat|petronas|surau|7-eleven|shell)\b|哪里|阴凉|நிழல்/i.test(q)) {
    const s = today.spot;
    if (s && s.tier === "verified") {
      return {
        text: en
          ? `Nearest verified shade spot is ${s.name}, ${s.distanceM} m away. Current level is ${lvl}${hi ? `, feels like ${hi}` : ""}.`
          : zh
            ? `最近的已核实遮荫点是 ${s.name}，距离 ${s.distanceM} 米。当前等级：${lvl}${hi ? `，体感 ${hi}` : ""}。`
            : ta
              ? `அருகிலுள்ள உறுதிப்படுத்தப்பட்ட நிழல் ${s.name} (${s.distanceM} மீ). நிலை: ${lvl}${hi ? `, உணரும் வெப்பம் ${hi}` : ""}.`
              : `Tempat teduh terdekat yang disahkan ialah ${s.name}, ${s.distanceM} m dari sini. Tahap sekarang ${lvl}${hi ? `, terasa ${hi}` : ""}.`,
        toolTrace: [{ tool: "find_spot", ms: 1 }],
        guard: "pass",
        openUnwell: false,
        source: "template",
      };
    }
    if (s) {
      // OSM map candidate: name it as a nearby place to check, never as a confirmed shade spot.
      return {
        text: en
          ? `${s.name} is about ${s.distanceM} m away on the map — TEDUH has not checked if it has shade. Look for a shaded or covered place. Level is ${lvl}.`
          : zh
            ? `地图上 ${s.name} 距离约 ${s.distanceM} 米——TEDUH 尚未核实那里是否有遮荫。请寻找有遮蔽的地方。当前等级：${lvl}。`
            : ta
              ? `வரைபடத்தில் ${s.name} சுமார் ${s.distanceM} மீ தொலைவில் — நிழல் உள்ளதா என TEDUH சரிபார்க்கவில்லை. மறைவிடம் தேடவும். நிலை ${lvl}.`
              : `${s.name} lebih kurang ${s.distanceM} m dari sini di peta — TEDUH belum semak sama ada ada teduh. Cari tempat berbumbung. Tahap ${lvl}.`,
        toolTrace: [{ tool: "find_spot", ms: 1 }],
        guard: "pass",
        openUnwell: false,
        source: "template",
      };
    }
    return {
      text: en
        ? `No verified shade spot nearby. Look for a petrol station or covered shop. Level is ${lvl}.`
        : zh
          ? `附近暂无已核实遮荫点，请寻找加油站或有遮蔽的商店。当前等级：${lvl}。`
          : ta
            ? `அருகில் நிழல் இடம் இல்லை. பெட்ரோல் நிலையம் பார்க்கவும். நிலை ${lvl}.`
            : `Tiada tempat teduh disahkan berdekatan. Cari stesen minyak atau kedai berbumbung. Tahap ${lvl}.`,
      toolTrace: [{ tool: "find_spot", ms: 1 }],
      guard: "pass",
      openUnwell: false,
      source: "template",
    };
  }

  // Rain questions: answered from the forecast array in the payload — pure code, no AI needed.
  if (/\b(hujan|rain|hujan ke|hujan tak)\b|下雨|雨|மழ\u0bc8/i.test(q)) {
    const rainy = today.forecast.find((h) => (h.rainPct ?? 0) >= 40);
    const first = rainy ?? today.forecast.find((h) => (h.rainPct ?? 0) > 0);
    if (first && first.rainPct !== null) {
      return {
        text: en
          ? `Rain possible around ${first.hour} (${first.rainPct}% chance). ${lvl} now.`
          : `Hujan mungkin sekitar ${first.hour} (${first.rainPct}% kemungkinan). Tahap sekarang ${lvl}.`,
        toolTrace: [{ tool: "get_risk", ms: 1 }],
        guard: "pass",
        openUnwell: false,
        source: "template",
      };
    }
    return {
      text: en
        ? `No rain expected in your shift hours today. ${lvl} now.`
        : `Tiada hujan dijangka dalam waktu syif anda hari ini. Tahap sekarang ${lvl}.`,
      toolTrace: [{ tool: "get_risk", ms: 1 }],
      guard: "pass",
      openUnwell: false,
      source: "template",
    };
  }

  // Earnings questions: the plan's RM figures, clearly approximate, or honest no-data.
  if (/\b(order|orders|pendapatan|hasil|dapat|income|earn|earned|rm)\b|收入|赚|வருமான/i.test(q)) {
    const f = today.plan;
    if (f && f.expectedLossRM !== null) {
      return {
        text: en
          ? `Based on your records: resting at ${f.restStart} costs about RM${f.expectedLossRM.toFixed(2)}. Add today's orders in Earnings for a better estimate.`
          : `Berdasarkan rekod anda: rehat ${f.restStart} rugi lebih kurang RM${f.expectedLossRM.toFixed(2)}. Tambah order hari ini di Pendapatan untuk anggaran lebih tepat.`,
        toolTrace: [{ tool: "get_rehat_plan", ms: 1 }],
        guard: "pass",
        openUnwell: false,
        source: "template",
      };
    }
    return {
      text: en
        ? "No earnings records yet, so I can't estimate order income. Add a screenshot or manual orders in Earnings - it's optional."
        : "Belum ada rekod pendapatan, jadi saya tak dapat anggar order. Tambah tangkapan skrin atau order manual di Pendapatan - ia pilihan.",
      toolTrace: [{ tool: "get_rehat_plan", ms: 1 }],
      guard: "pass",
      openUnwell: false,
      source: "template",
    };
  }

  const p = today.plan;
  if (/\b(rehat|bila|rest|when|rugi|loss|berapa)\b|休息|什么时候|எப்போது/i.test(q)) {
    if (p) {
      const rmTxt = p.expectedLossRM !== null
        ? en
          ? `, about RM${p.expectedLossRM.toFixed(2)} loss.`
          : zh
            ? `，约少赚 RM${p.expectedLossRM.toFixed(2)}。`
            : ta
              ? `, சுமார் RM${p.expectedLossRM.toFixed(2)} இழப்பு.`
              : `, rugi lebih kurang RM${p.expectedLossRM.toFixed(2)}.`
        : ".";
      return {
        text: en
          ? `${lvl}${hi ? `, feels like ${hi}` : ""}. Rehat murah at ${p.restStart} (${p.minutesUntil} min left)${rmTxt}`
          : zh
            ? `当前${lvl}${hi ? `，体感 ${hi}` : ""}。建议 ${p.restStart} 休息（还有 ${p.minutesUntil} 分钟）${rmTxt}`
            : ta
              ? `${lvl}${hi ? `, வெப்பம் ${hi}` : ""}. ${p.restStart} மணிக்கு ஓய்வு (${p.minutesUntil} நிமி மீதி)${rmTxt}`
              : `${lvl}${hi ? `, terasa ${hi}` : ""}. Rehat murah ${p.restStart}, ${p.minutesUntil} minit lagi${rmTxt}`,
        toolTrace: [{ tool: "get_risk", ms: 1 }, { tool: "get_rehat_plan", ms: 1 }],
        guard: "pass",
        openUnwell: false,
        source: "template",
      };
    }
  }

  if (p) {
    return {
      text: en
        ? `${lvl}${hi ? `, feels like ${hi}` : ""}. Rehat murah at ${p.restStart}. Drink water regularly.`
        : zh
          ? `当前${lvl}${hi ? `，体感 ${hi}` : ""}。建议 ${p.restStart} 休息，请常喝水。`
          : ta
            ? `${lvl}${hi ? `, வெப்பம் ${hi}` : ""}. ${p.restStart} ஓய்வு. அடிக்கடி தண்ணீர் குடிக்கவும்.`
            : `${lvl}${hi ? `, terasa ${hi}` : ""}. Rehat murah ${p.restStart}. Minum air kerap.`,
      toolTrace: [{ tool: "get_risk", ms: 1 }, { tool: "get_rehat_plan", ms: 1 }],
      guard: "pass",
      openUnwell: false,
      source: "template",
    };
  }

  const loc = today.location?.label;
  const spotHint = today.spot ? `${today.spot.name} (${today.spot.distanceM} m)` : null;

  return {
    text: en
      ? `${loc ? `In ${loc}, heat` : "Current heat"} level is ${lvl}${hi ? ` (feels like ${hi})` : ""}.${spotHint ? ` Nearest shade: ${spotHint}.` : " Drink water regularly."}`
      : zh
        ? `${loc ? `${loc}当前热风险` : "当前热风险"}为${lvl}${hi ? `（体感 ${hi}）` : ""}。${spotHint ? `最近遮荫处：${spotHint}。` : "请常喝水。"}`
        : ta
          ? `${loc ? `${loc}-இல் ` : ""}தற்போதைய நிலை ${lvl}${hi ? ` (உணரும் வெப்பம் ${hi})` : ""}.${spotHint ? ` அருகிலுள்ள நிழல்: ${spotHint}.` : " தண்ணீர் குடிக்கவும்."}`
          : `${loc ? `Di ${loc}, tahap` : "Tahap"} sekarang ${lvl}${hi ? ` (terasa ${hi})` : ""}.${spotHint ? ` Teduh terdekat: ${spotHint}.` : " Minum air kerap."}`,
    toolTrace: [{ tool: "get_risk", ms: 1 }],
    guard: "pass",
    openUnwell: false,
    source: "template",
  };
}
