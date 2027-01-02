import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  FolderOpen,
  HardDrive,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { formatBytes, type SavedJourneySummary } from "./journeyStorage";

interface JourneyHistoryModalProps {
  open: boolean;
  activeJourneyId: string | null;
  items: SavedJourneySummary[];
  totalBytes: number;
  loading: boolean;
  onClose: () => void;
  onOpenJourney: (id: string) => void;
  onDeleteJourney: (id: string) => void;
  onCleanupKeepLatest: (keepCount: number) => void;
  onCleanupAll: () => void;
}

export function JourneyHistoryModal({
  open,
  activeJourneyId,
  items,
  totalBytes,
  loading,
  onClose,
  onOpenJourney,
  onDeleteJourney,
  onCleanupKeepLatest,
  onCleanupAll,
}: JourneyHistoryModalProps) {
  const [query, setQuery] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useEffect(() => {
    if (!confirmClearAll) return;
    const t = window.setTimeout(() => setConfirmClearAll(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmClearAll]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.packageName ?? "").toLowerCase().includes(q),
    );
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                User Journey History
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Auto-saved locally in IndexedDB · Reopen past flows or clean up storage
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Storage & Cleanup Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/80 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
            <span className="font-semibold">{formatBytes(totalBytes)}</span>
            <span className="text-zinc-500">
              across {items.length} saved journey{items.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {items.length > 3 && (
              <button
                type="button"
                onClick={() => onCleanupKeepLatest(3)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                title="Delete older journeys and keep only the 3 most recent"
              >
                <Sparkles className="h-3 w-3" />
                Keep Latest 3
              </button>
            )}
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirmClearAll) {
                    setConfirmClearAll(false);
                    onCleanupAll();
                  } else {
                    setConfirmClearAll(true);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  confirmClearAll
                    ? "border-rose-500 bg-rose-600 text-white hover:bg-rose-500"
                    : "border-rose-500/35 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                }`}
              >
                <Trash2 className="h-3 w-3" />
                {confirmClearAll ? "Confirm Clean Up All?" : "Clean Up All"}
              </button>
            )}
          </div>
        </div>

        {/* Search */}
        {items.length > 0 && (
          <div className="border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by journey name or package…"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              />
            </div>
          </div>
        )}

        {/* History List */}
        <div className="flex-1 overflow-y-auto p-3">
          {loading && items.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              Loading saved journeys…
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
              {items.length === 0
                ? "No saved journeys yet. Capture a start screen and your flow will auto-save here."
                : "No journeys match your search."}
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => {
                const isActive = item.id === activeJourneyId;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                      isActive
                        ? "border-emerald-500/50 bg-emerald-500/5"
                        : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="h-14 w-9 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-black dark:border-zinc-700">
                      {item.thumbnailDataUrl && (
                        <img
                          src={item.thumbnailDataUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.name}
                        </span>
                        {isActive && (
                          <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                        <span>
                          {item.screenCount} screen
                          {item.screenCount === 1 ? "" : "s"} · {item.stepCount}{" "}
                          step{item.stepCount === 1 ? "" : "s"}
                        </span>
                        <span className="font-mono">
                          {formatBytes(item.sizeBytes)}
                        </span>
                        <span>
                          {new Date(item.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      {item.packageName && (
                        <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-400">
                          {item.packageName}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenJourney(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500"
                      >
                        <FolderOpen className="h-3 w-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteJourney(item.id)}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                        title="Delete this journey to free storage"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
