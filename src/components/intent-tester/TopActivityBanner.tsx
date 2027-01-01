import { Activity, Copy, RefreshCw } from "lucide-react";
import type { TopActivityInfo } from "../../lib/types";

interface TopActivityBannerProps {
  activeSerial: string | null;
  topActivity: TopActivityInfo | null;
  loadingTop: boolean;
  onUse: (activity: TopActivityInfo) => void;
  onCopy: (text: string) => void;
  onRefresh: () => void;
}

export function TopActivityBanner({
  activeSerial,
  topActivity,
  loadingTop,
  onUse,
  onCopy,
  onRefresh,
}: TopActivityBannerProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex min-w-0 items-center gap-2.5">
        <Activity className="h-4 w-4 shrink-0 text-emerald-500" />
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Top Resumed Activity
          </div>
          {topActivity?.activity ? (
            <div className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
              {topActivity.activity}
            </div>
          ) : (
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {activeSerial ? "No resumed activity detected" : "Connect a device to inspect"}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {topActivity?.activity && (
          <>
            <button
              type="button"
              onClick={() => onUse(topActivity)}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            >
              Use
            </button>
            <button
              type="button"
              onClick={() => onCopy(topActivity.activity ?? "")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            >
              <Copy className="h-3 w-3" />
              Copy
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onRefresh}
          disabled={!activeSerial || loadingTop}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3 w-3 ${loadingTop ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>
    </div>
  );
}
