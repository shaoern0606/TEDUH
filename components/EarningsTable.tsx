"use client";
import { Fragment } from "react";
import { t, type UiLang } from "@/lib/i18n";
import { isValidTime } from "@/lib/earnings";

export type EditableRow = {
  id: string;
  time: string;
  amountRM: string;
  lowConfidence: boolean;
};

export function EarningsTable({
  rows,
  onChange,
  onRemove,
  lang,
}: {
  rows: EditableRow[];
  onChange: (id: string, field: "time" | "amountRM", val: string) => void;
  onRemove: (id: string) => void;
  lang: UiLang;
}) {
  /** Riders type "1205" or "12:05"; normalise keystrokes into HH:MM so no colon key is needed. */
  const onTime = (id: string, raw: string) => {
    // Accept an optional trailing p/a marker: "1105p" → 23:05, "705a" → 07:05.
    const m = /^(\d{1,2})(\d{2})?\s*([ap])?$/i.exec(raw.replace(/[\s.:]/g, ""));
    if (!m) return;
    let h = Number(m[1]);
    const min = m[2] ?? "00";
    const ap = m[3]?.toLowerCase();
    if (ap === "p" && h !== 12) h += 12;
    if (ap === "a" && h === 12) h = 0;
    const time = `${String(h).padStart(2, "0")}:${min}`;
    onChange(id, "time", time);
  };

  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-surface">
      <table className="w-full table-fixed text-left text-[15px]">
        <colgroup>
          <col className="w-[40%]" />
          <col className="w-[40%]" />
          <col className="w-[20%]" />
        </colgroup>
        <thead className="bg-bg text-[12px] font-bold text-ink2">
          <tr>
            <th className="px-3 py-2">{t("timeCol", undefined, lang)}</th>
            <th className="px-3 py-2">{t("rmCol", undefined, lang)}</th>
            <th className="w-12 px-2 py-2 text-right"><span className="sr-only">{t("deleteCol", undefined, lang)}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const amt = Number(r.amountRM);
            const badTime = !isValidTime(r.time);
            const badAmt = !Number.isFinite(amt) || amt < 1 || amt > 100;
            const warn = r.lowConfidence || badTime || badAmt;
            return (
              <Fragment key={r.id}>
                {r.lowConfidence && (
                  <tr className="border-t border-line bg-[#FEF6D8]">
                    <td colSpan={3} className="px-3 pt-2 text-[12px] font-semibold leading-snug text-[#9A4B00]">
                      {t("lowConfRow", undefined, lang)}
                    </td>
                  </tr>
                )}
              <tr className={`${warn ? "bg-[#FEF6D8]" : ""}`}>
                <td className="px-2 py-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    aria-label={t("timeCol", undefined, lang)}
                    aria-invalid={badTime}
                    value={r.time}
                    onChange={(e) => onTime(r.id, e.target.value)}
                    placeholder="1205"
                    className={`min-h-12 w-full rounded-[10px] border px-2 font-mono text-[15px] ${badTime ? "border-[#C21F1F]" : "border-line bg-bg"}`}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <input
                    type="number"
                    step="0.10"
                    min="1"
                    max="100"
                    inputMode="decimal"
                    aria-label={t("rmCol", undefined, lang)}
                    aria-invalid={badAmt}
                    value={r.amountRM}
                    onChange={(e) => onChange(r.id, "amountRM", e.target.value)}
                    placeholder="6.20"
                    className={`min-h-12 w-full rounded-[10px] border px-2 font-mono text-[15px] ${badAmt ? "border-[#C21F1F]" : "border-line bg-bg"}`}
                  />
                </td>
                <td className="px-2 py-1.5 text-right">
                  <button type="button" aria-label={t("removeRow", undefined, lang)} onClick={() => onRemove(r.id)} className="grid h-12 w-12 place-items-center rounded-[10px] text-[18px] font-bold text-ink2">×</button>
                </td>
              </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
