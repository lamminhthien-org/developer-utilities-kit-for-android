import { ChevronDown, ChevronRight, Globe, Search } from "lucide-react";
import type { RnNetworkEntry } from "../../lib/types";
import { methodBadgeClass, statusBadgeClass } from "./constants";

interface NetworkInspectorPanelProps {
  entries: RnNetworkEntry[];
  networkSearch: string;
  onNetworkSearchChange: (value: string) => void;
  expandedNetworkId: string | null;
  onToggleExpand: (id: string) => void;
}

export function NetworkInspectorPanel({
  entries,
  networkSearch,
  onNetworkSearchChange,
  expandedNetworkId,
  onToggleExpand,
}: NetworkInspectorPanelProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={networkSearch}
            onChange={(e) => onNetworkSearchChange(e.target.value)}
            placeholder="Filter URL, method, or source…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <Globe className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            No HTTP requests captured yet.
          </p>
        </div>
      ) : (
        <div className="max-h-[460px] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/70">
          {entries.map((req) => {
            const expanded = expandedNetworkId === req.id;
            return (
              <div key={req.id}>
                <button
                  type="button"
                  onClick={() => onToggleExpand(req.id)}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                >
                  {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  )}
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${methodBadgeClass(
                      req.method,
                    )}`}
                  >
                    {req.method}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                      req.status,
                    )}`}
                  >
                    {req.status ?? "—"}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                    {req.url}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                    {req.durationMs !== null ? `${req.durationMs} ms` : "—"}
                  </span>
                </button>

                {expanded && (
                  <div className="border-t border-zinc-100 bg-zinc-50/80 px-9 py-3 text-[11px] dark:border-zinc-800/70 dark:bg-zinc-950/60">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div>
                        <span className="text-zinc-400">Timestamp</span>
                        <p className="font-mono text-zinc-700 dark:text-zinc-300">
                          {req.timestamp}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-400">Source</span>
                        <p className="font-mono text-zinc-700 dark:text-zinc-300">
                          {req.source}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-400">Duration</span>
                        <p className="font-mono text-zinc-700 dark:text-zinc-300">
                          {req.durationMs !== null ? `${req.durationMs} ms` : "—"}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2">
                      <span className="text-zinc-400">URL</span>
                      <p className="break-all font-mono text-zinc-800 dark:text-zinc-200">
                        {req.url}
                      </p>
                    </div>
                    {req.detail && (
                      <div className="mt-2">
                        <span className="text-zinc-400">Detail</span>
                        <pre className="mt-1 max-h-48 overflow-auto rounded-lg border border-zinc-200 bg-white p-2 font-mono text-[10px] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                          {req.detail}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
