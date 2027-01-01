import type { FormEvent } from "react";
import { Loader2, Plus, SlidersHorizontal, Sparkles } from "lucide-react";
import type { AppOpEntry } from "../../lib/types";
import {
  APP_OP_MODES,
  MODE_BADGE,
  QA_PRESETS,
  type AppOpMode,
} from "./constants";

interface AppOpsPanelProps {
  selectedPkg: string;
  appOps: AppOpEntry[];
  totalCount: number;
  loading: boolean;
  busyKey: string | null;
  customOp: string;
  onCustomOpChange: (value: string) => void;
  customMode: AppOpMode;
  onCustomModeChange: (mode: AppOpMode) => void;
  onAddCustomAppOp: (e: FormEvent) => void;
  onSetAppOp: (op: string, mode: string) => void;
}

export function AppOpsPanel({
  selectedPkg,
  appOps,
  totalCount,
  loading,
  busyKey,
  customOp,
  onCustomOpChange,
  customMode,
  onCustomModeChange,
  onAddCustomAppOp,
  onSetAppOp,
}: AppOpsPanelProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Quick QA Presets */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
          Quick QA Presets
        </div>
        <div className="flex flex-wrap gap-2">
          {QA_PRESETS.map((preset) => {
            const isBusy = busyKey === `op:${preset.op}`;
            return (
              <button
                key={`${preset.op}:${preset.mode}`}
                type="button"
                disabled={busyKey !== null}
                onClick={() => onSetAppOp(preset.op, preset.mode)}
                title={`${preset.description} (${preset.op} → ${preset.mode})`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:text-emerald-300"
              >
                {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{preset.label}</span>
                <span
                  className={`rounded px-1 py-0.5 text-[10px] font-semibold uppercase ${
                    MODE_BADGE[preset.mode] ?? MODE_BADGE.default
                  }`}
                >
                  {preset.mode}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom / New AppOp Form */}
      <form
        onSubmit={onAddCustomAppOp}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
      >
        <input
          type="text"
          value={customOp}
          onChange={(e) => onCustomOpChange(e.target.value)}
          placeholder="Custom AppOp name (e.g. SYSTEM_ALERT_WINDOW)"
          className="min-w-[220px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <select
          value={customMode}
          onChange={(e) => onCustomModeChange(e.target.value as AppOpMode)}
          className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
        >
          {APP_OP_MODES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!customOp.trim() || busyKey !== null}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Set AppOp
        </button>
      </form>

      {/* AppOps List */}
      <div className="flex min-h-[260px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <span>
            {appOps.length} AppOp{appOps.length === 1 ? "" : "s"}
          </span>
          <span className="font-mono text-[10px]">{selectedPkg}</span>
        </div>
        <div className="flex-1 overflow-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {loading && totalCount === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading AppOps…
            </div>
          ) : appOps.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
              <SlidersHorizontal className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
              <p>No AppOps entries returned for this package.</p>
              <p className="mt-1">Use the presets or custom AppOp form above to set one.</p>
            </div>
          ) : (
            appOps.map((entry: AppOpEntry) => {
              const isBusy = busyKey === `op:${entry.op}`;
              return (
                <div
                  key={entry.op}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                        {entry.op}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          MODE_BADGE[entry.mode] ?? MODE_BADGE.default
                        }`}
                      >
                        {entry.mode}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      {entry.time && <span>last: {entry.time}</span>}
                      {entry.rejectTime && (
                        <span className="text-red-500">rejected: {entry.rejectTime}</span>
                      )}
                      {!entry.time && !entry.rejectTime && (
                        <span className="truncate">{entry.raw}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isBusy && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                    )}
                    <select
                      value={entry.mode}
                      disabled={busyKey !== null}
                      onChange={(e) => onSetAppOp(entry.op, e.target.value)}
                      aria-label={`Mode for ${entry.op}`}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                    >
                      {APP_OP_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
