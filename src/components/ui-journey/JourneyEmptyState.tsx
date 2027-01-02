import { Camera, Clock, GitBranch, Loader2, Sparkles } from "lucide-react";
import type { UiSnapshot } from "../../lib/types";

interface JourneyEmptyStateProps {
  activeSerial: string | null;
  isBusy: boolean;
  inspectorSnapshot: UiSnapshot | null;
  historyCount: number;
  onStartFresh: () => void;
  onSeedFromInspector: (snapshot: UiSnapshot) => void;
  onOpenHistory: () => void;
}

export function JourneyEmptyState({
  activeSerial,
  isBusy,
  inspectorSnapshot,
  historyCount,
  onStartFresh,
  onSeedFromInspector,
  onOpenHistory,
}: JourneyEmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
        <GitBranch className="h-6 w-6" />
      </div>
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        Interactive UI Journey &amp; Step-by-Step Guideline
      </h2>
      <p className="mt-1.5 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
        Capture your starting screen, then tap or swipe directly on the live
        preview. Turn recorded flows into a{" "}
        <strong className="text-emerald-600 dark:text-emerald-400">
          step-by-step guideline
        </strong>
        , interactive{" "}
        <strong className="text-sky-600 dark:text-sky-400">slide deck</strong>,
        or animated{" "}
        <strong className="text-violet-600 dark:text-violet-400">
          video walkthrough
        </strong>
        .
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onStartFresh}
          disabled={isBusy || !activeSerial}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          Capture Start Screen
        </button>
        {inspectorSnapshot && (
          <button
            type="button"
            onClick={() => onSeedFromInspector(inspectorSnapshot)}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Use Current Inspector Snapshot
          </button>
        )}
        {historyCount > 0 && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Clock className="h-3.5 w-3.5 text-emerald-500" />
            Open History ({historyCount})
          </button>
        )}
      </div>
    </div>
  );
}
