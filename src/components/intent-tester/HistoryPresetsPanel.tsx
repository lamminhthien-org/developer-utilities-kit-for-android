import { Bookmark, CheckCircle2, History, Play, Trash2, XCircle } from "lucide-react";
import type { IntentRequest } from "../../lib/types";
import { formatShortTime, type SavedIntentItem } from "./utils";

interface HistoryPresetsPanelProps {
  historyTab: "history" | "presets";
  onHistoryTabChange: (tab: "history" | "presets") => void;
  history: SavedIntentItem[];
  presets: SavedIntentItem[];
  activeSerial: string | null;
  running: boolean;
  onClearHistory: () => void;
  onLoadRequest: (request: IntentRequest) => void;
  onRunRequest: (request: IntentRequest) => void;
  onDeleteItem: (id: string, from: "history" | "presets") => void;
}

export function HistoryPresetsPanel({
  historyTab,
  onHistoryTabChange,
  history,
  presets,
  activeSerial,
  running,
  onClearHistory,
  onLoadRequest,
  onRunRequest,
  onDeleteItem,
}: HistoryPresetsPanelProps) {
  const items = historyTab === "history" ? history : presets;

  return (
    <div className="flex max-h-[70vh] min-h-[300px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:max-h-[calc(100vh-14rem)] dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onHistoryTabChange("history")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              historyTab === "history"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            <History className="h-3 w-3" />
            History ({history.length})
          </button>
          <button
            type="button"
            onClick={() => onHistoryTabChange("presets")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              historyTab === "presets"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            <Bookmark className="h-3 w-3" />
            Presets ({presets.length})
          </button>
        </div>
        {historyTab === "history" && history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="text-[10px] font-medium text-zinc-400 hover:text-red-500"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/70">
        {items.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center p-6 text-center text-xs text-zinc-400">
            {historyTab === "history" ? (
              <>
                <History className="mb-2 h-5 w-5 text-zinc-300 dark:text-zinc-700" />
                <p>No intents executed yet</p>
              </>
            ) : (
              <>
                <Bookmark className="mb-2 h-5 w-5 text-zinc-300 dark:text-zinc-700" />
                <p>Save frequently used links or broadcasts as presets</p>
              </>
            )}
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="group flex items-start gap-2 px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
            >
              <button
                type="button"
                onClick={() => onLoadRequest(item.request)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {item.request.mode}
                  </span>
                  {typeof item.success === "boolean" &&
                    (item.success ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="h-3 w-3 shrink-0 text-red-500" />
                    ))}
                  <span className="ml-auto font-mono text-[10px] text-zinc-400">
                    {formatShortTime(item.timestamp)}
                  </span>
                </div>
                <p className="mt-1 truncate font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                  {item.label}
                </p>
                {item.command && (
                  <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    {item.command}
                  </p>
                )}
              </button>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  title="Re-run intent"
                  disabled={!activeSerial || running}
                  onClick={() => onRunRequest(item.request)}
                  className="rounded p-1 text-zinc-400 hover:bg-emerald-500/15 hover:text-emerald-600 disabled:opacity-30 dark:hover:text-emerald-400"
                >
                  <Play className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Delete"
                  onClick={() => onDeleteItem(item.id, historyTab)}
                  className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
