"use client";
import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      // Check for SW updates on load and whenever the tab regains focus, so a new
      // deployment replaces the cached shell promptly instead of waiting for the browser.
      reg.update().catch(() => undefined);
      const onVisible = () => reg.update().catch(() => undefined);
      document.addEventListener("visibilitychange", onVisible);
      return () => document.removeEventListener("visibilitychange", onVisible);
    }).catch(() => undefined);
  }, []);
  return null;
}
