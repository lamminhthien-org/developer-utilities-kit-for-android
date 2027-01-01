import { CheckCircle2, History, Loader2, XCircle } from "lucide-react";
import type { EventLogEntry } from "../../lib/types";
import { CATEGORY_BADGE, formatTime } from "./eventLogUtils";

interface EventLogEntryListProps {
  entries: EventLogEntry[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function EventLogEntryList({
  entries,
  loading,
  selectedId,
  onSelect,
}: EventLogEntryListProps) {
  return (
    <div className="flex min-h-[260px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span>{entries.length} event{entries.length === 1 ? "" : "s"}</span>
        <span>Newest first</span>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
        {loading && entries.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading event logs…
          </div>
        ) : entries.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
            <History className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
            <p className="font-medium text-zinc-700 dark:text-zinc-300">No events recorded yet</p>
            <p className="mt-1">Every ADB command executed by the app will appear here automatically.</p>
          </div>
        ) : (
          entries.map((entry) => {
            const selected = entry.id === selectedId;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelect(entry.id)}
                className={`flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors ${
                  selected
                    ? "bg-emerald-500/10 dark:bg-emerald-500/15"
                    : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {entry.success ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-red-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        CATEGORY_BADGE[entry.category] ?? CATEGORY_BADGE.system
                      }`}
                    >
                      {entry.category}
                    </span>
                    {entry.serial && (
                      <span className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                        {entry.serial}
                      </span>
                    )}
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-zinc-400">
                      {entry.durationMs}ms · {formatTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                    {entry.command}
                  </p>
                  {(entry.stderr || entry.stdout || entry.meta) && (
                    <p
                      className={`mt-0.5 truncate font-mono text-[10px] ${
                        !entry.success && entry.stderr
                          ? "text-red-500"
                          : "text-zinc-500 dark:text-zinc-400"
                      }`}
                    >
                      {entry.stderr || entry.stdout || entry.meta}
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
