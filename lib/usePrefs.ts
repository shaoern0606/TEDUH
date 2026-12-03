// Client hook for rider preferences + reactive language updates across components.
"use client";
import { useEffect, useState } from "react";
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from "@/lib/prefs";

const EVENT = "teduh:prefs";

export function usePrefs() {
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [hasSaved, setHasSaved] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const p = loadPrefs();
      setHasSaved(p !== null);
      if (p) setPrefsState(p);
      setReady(true);
    };
    refresh();
    window.addEventListener(EVENT, refresh);
    return () => window.removeEventListener(EVENT, refresh);
  }, []);

  const updatePrefs = (next: Prefs) => {
    savePrefs(next);
    setHasSaved(true);
    setPrefsState(next);
    window.dispatchEvent(new CustomEvent(EVENT));
  };

  return { prefs, hasSaved, ready, updatePrefs };
}
