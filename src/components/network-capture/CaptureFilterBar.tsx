import { Download, Search, Trash2 } from "lucide-react";
import {
  formatBytes,
  type CaptureStats,
  type ProtocolFilter,
  type QuickFilter,
} from "./utils";

interface CaptureFilterBarProps {
  search: string;
  protocolFilter: ProtocolFilter;
  quickFilter: QuickFilter;
  stats: CaptureStats;
  filteredCount: number;
  totalEntriesCount: number;
  onSearchChange: (value: string) => void;
  onProtocolFilterChange: (value: ProtocolFilter) => void;
  onQuickFilterChange: (value: QuickFilter) => void;
  onExportJson: () => void;
  onClearEntries: () => void;
}

export function CaptureFilterBar({
  search,
  protocolFilter,
  quickFilter,
  stats,
  filteredCount,
  totalEntriesCount,
  onSearchChange,
  onProtocolFilterChange,
  onQuickFilterChange,
  onExportJson,
  onClearEntries,
}: CaptureFilterBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter host, URL, method..."
            className="w-56 rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-3 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          />
        </div>

        <div className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
          {(["all", "http", "https"] as ProtocolFilter[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onProtocolFilterChange(p)}
              className={`rounded-md px-2 py-1 font-medium uppercase ${
                protocolFilter === p
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(["all", "GET", "POST", "CONNECT", "2xx", "err"] as QuickFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onQuickFilterChange(f)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                quickFilter === f
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-zinc-200 bg-white text-zinc-500 hover:text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              {f === "err" ? "4xx/5xx" : f}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
        <span>
          <strong className="text-zinc-700 dark:text-zinc-200">{stats.total}</strong> req
        </span>
        <span>•</span>
        <span>{stats.httpCount} HTTP</span>
        <span>•</span>
        <span>{stats.httpsCount} HTTPS</span>
        <span>•</span>
        <span>{formatBytes(stats.totalBytes)}</span>
        <button
          type="button"
          disabled={filteredCount === 0}
          onClick={onExportJson}
          title="Export filtered capture as JSON"
          className="ml-1 inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <Download className="h-3 w-3" />
          Export
        </button>
        <button
          type="button"
          disabled={totalEntriesCount === 0}
          onClick={onClearEntries}
          title="Clear captured entries"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <Trash2 className="h-3 w-3" />
          Clear
        </button>
      </div>
    </div>
  );
}
