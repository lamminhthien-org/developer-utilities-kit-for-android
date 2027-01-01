import { Search, Terminal } from "lucide-react";
import type { RnLogEntry } from "../../lib/types";
import {
  LEVEL_META,
  LEVEL_STYLES,
  ROW_TEXT_COLOR,
  type LogLevelFilter,
} from "./constants";

interface ConsoleLogsPanelProps {
  logs: RnLogEntry[];
  levelFilter: LogLevelFilter;
  onLevelFilterChange: (level: LogLevelFilter) => void;
  levelCounts: Record<LogLevelFilter, number>;
  logSearch: string;
  onLogSearchChange: (value: string) => void;
  capturing: boolean;
}

export function ConsoleLogsPanel({
  logs,
  levelFilter,
  onLevelFilterChange,
  levelCounts,
  logSearch,
  onLogSearchChange,
  capturing,
}: ConsoleLogsPanelProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-1">
          {(["ALL", "I", "W", "E"] as LogLevelFilter[]).map((lvl) => {
            const meta = LEVEL_META[lvl];
            const count = levelCounts[lvl];
            const active = levelFilter === lvl;
            return (
              <button
                key={lvl}
                type="button"
                title={meta.description}
                onClick={() => onLevelFilterChange(lvl)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? meta.activeClass
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                }`}
              >
                <span>{meta.label}</span>
                {lvl !== "ALL" && count > 0 && (
                  <span
                    className={`rounded px-1 text-[9px] tabular-nums ${
                      active
                        ? "bg-black/20 text-white"
                        : "bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={logSearch}
            onChange={(e) => onLogSearchChange(e.target.value)}
            placeholder="Search logs or tag…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <Terminal className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {capturing
              ? "Waiting for log entries…"
              : "Click Start Capture to stream React Native / logcat console output."}
          </p>
        </div>
      ) : (
        <div className="max-h-[460px] divide-y divide-zinc-100 overflow-y-auto font-mono text-[11px] dark:divide-zinc-800/70">
          {logs.map((entry) => {
            const lvl = entry.level.toUpperCase();
            return (
              <div
                key={entry.id}
                className={`flex items-start gap-2 px-3 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 ${
                  ROW_TEXT_COLOR[lvl] ?? "text-zinc-800 dark:text-zinc-200"
                }`}
              >
                <span className="shrink-0 text-zinc-400 dark:text-zinc-500">
                  {entry.timestamp}
                </span>
                <span
                  title={LEVEL_META[lvl]?.description ?? `Log level: ${lvl}`}
                  className={`w-14 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-bold leading-none ${
                    LEVEL_STYLES[lvl] ?? LEVEL_STYLES.V
                  }`}
                >
                  {LEVEL_META[lvl]?.label.toUpperCase() ?? lvl}
                </span>
                <span className="shrink-0 max-w-[140px] truncate font-semibold text-zinc-600 dark:text-zinc-300">
                  {entry.tag}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                  {entry.message}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
