"use client";
import { useEffect, useState } from "react";
import { t, type UiLang } from "@/lib/i18n";
import type { AreaCoords } from "@/lib/locationClient";

type Match = AreaCoords & { displayName: string };

export function AreaSearch({
  lang,
  onSelect,
}: {
  lang: UiLang;
  onSelect: (m: AreaCoords) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Match[]>([]);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    const ctrl = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/location/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { results?: Match[] } | null) => {
          setResults(d?.results ?? []);
          setSearched(true);
        })
        .catch(() => { /* aborted or offline */ });
    }, 280);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [query]);

  return (
    <div className="space-y-1.5">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("searchAreaPh", undefined, lang)}
        aria-label={t("searchAreaPh", undefined, lang)}
        className="min-h-12 w-full rounded-[14px] border border-line bg-bg px-3 text-[14px]"
      />
      {results.length > 0 && (
        <div className="space-y-1 rounded-[14px] border border-line bg-surface p-1.5">
          {results.map((r) => (
            <button
              key={`${r.name}-${r.lat}-${r.lon}`}
              type="button"
              onClick={() => {
                onSelect({ name: r.name, lat: r.lat, lon: r.lon });
                setQuery("");
                setResults([]);
                setSearched(false);
              }}
              className="flex min-h-12 w-full flex-col justify-center rounded-[10px] px-3 py-1.5 text-left hover:bg-bg"
            >
              <span className="text-[14px] font-bold text-ink">{r.name}</span>
              <span className="truncate text-[11px] text-ink2">{r.displayName}</span>
            </button>
          ))}
        </div>
      )}
      {searched && results.length === 0 && query.trim().length >= 2 && (
        <p className="text-[12px] text-ink2">{t("noSearchResults", undefined, lang)}</p>
      )}
    </div>
  );
}
