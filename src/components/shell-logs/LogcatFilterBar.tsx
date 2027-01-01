import { AlertTriangle, Search, X } from "lucide-react";
import { LEVEL_META } from "./constants";
import type { LogcatState } from "./useLogcat";

interface LogcatFilterBarProps {
  logcat: LogcatState;
}

export function LogcatFilterBar({ logcat }: LogcatFilterBarProps) {
  const {
    search,
    setSearch,
    levelFilter,
    setLevelFilter,
    levelCounts,
    minSeverityMode,
    setMinSeverityMode,
    crashesOnly,
    setCrashesOnly,
    crashCount,
    autoScroll,
    setAutoScroll,
    excludedTerms,
    setExcludedTerms,
  } = logcat;

  return (
    <>
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tag, message, or PID…"
            className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-7 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              title="Clear search filter"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          {(["ALL", "V", "D", "I", "W", "E", "F"] as const).map((lvl) => {
            const meta = LEVEL_META[lvl];
            const count = levelCounts[lvl];
            const active = levelFilter === lvl;
            return (
              <button
                key={lvl}
                type="button"
                title={meta.description}
                onClick={() => setLevelFilter(lvl)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                  active
                    ? meta.activeClass
                    : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                <span>{meta.label}</span>
                {lvl !== "ALL" && count > 0 && (
                  <span
                    className={`rounded px-1 text-[9px] tabular-nums ${
                      active
                        ? "bg-black/20 text-white"
                        : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMinSeverityMode((v) => !v)}
            disabled={levelFilter === "ALL"}
            title={
              minSeverityMode
                ? "Minimum severity mode (≥): shows selected level and higher. Click for exact level only."
                : "Exact level mode (=): shows only the selected level. Click for selected level and higher (≥)."
            }
            className={`ml-0.5 rounded border px-1.5 py-1 font-mono text-[10px] font-semibold transition-colors disabled:opacity-35 ${
              minSeverityMode
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            {minSeverityMode ? "≥" : "="}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCrashesOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            crashesOnly
              ? "border-red-500/50 bg-red-500/15 text-red-700 dark:text-red-400"
              : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Crashes Only ({crashCount})
        </button>

        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-zinc-500">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(e) => setAutoScroll(e.target.checked)}
            className="rounded border-zinc-300 text-emerald-500"
          />
          Auto-scroll
        </label>
      </div>

      {/* Excluded Terms */}
      {excludedTerms.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-zinc-500 dark:text-zinc-400">Excluded:</span>
          {excludedTerms.map((term) => (
            <span
              key={term}
              className="inline-flex max-w-[240px] items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] text-red-700 dark:text-red-300"
            >
              <span className="truncate" title={term}>
                {term}
              </span>
              <button
                type="button"
                onClick={() =>
                  setExcludedTerms((prev) => prev.filter((t) => t !== term))
                }
                title={`Remove exclude filter "${term}"`}
                className="shrink-0 rounded p-0.5 hover:bg-red-500/20"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => setExcludedTerms([])}
            className="text-[10px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            Clear all
          </button>
        </div>
      )}
    </>
  );
}
