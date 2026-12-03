"use client";
import { useRef } from "react";
import { authHeaders } from "@/lib/deviceToken";
import { t } from "@/lib/i18n";
import { usePrefs } from "@/lib/usePrefs";
import { UnwellOverlay } from "./UnwellOverlay";

export function UnwellButton() {
  const ref = useRef<HTMLDialogElement>(null);
  const { prefs } = usePrefs();

  function open() {
    ref.current?.showModal();
    // Only logs that the overlay was opened; answers are never sent or stored.
    void fetch("/api/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ type: "unwell_opened" }),
    }).catch(() => null);
  }

  return (
    <>
      <button type="button" onClick={open} className="min-h-[52px] w-full rounded-[14px] bg-[#C21F1F] text-[17px] font-bold text-white shadow-sm">
        {t("unwell", undefined, prefs.lang)}
      </button>
      <UnwellOverlay ref={ref} />
    </>
  );
}
