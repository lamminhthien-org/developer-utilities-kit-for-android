import { AlertCircle, Info, Loader2, Play, Square, Unplug } from "lucide-react";
import type { NetworkDropConfig, NetworkDropEvent } from "../../lib/types";
import { DROP_MODES, QUICK_DROP_SECONDS } from "./constants";

interface DisconnectSimPanelProps {
  activeSerial: string | null;
  dropMode: NetworkDropConfig["mode"];
  dropSeconds: string;
  cycles: string;
  gapSeconds: string;
  dropRunning: boolean;
  dropEvent: NetworkDropEvent | null;
  onDropModeChange: (mode: NetworkDropConfig["mode"]) => void;
  onDropSecondsChange: (val: string) => void;
  onCyclesChange: (val: string) => void;
  onGapSecondsChange: (val: string) => void;
  onStartDrop: (overrideSeconds?: number) => void;
  onStopDrop: () => void;
}

export function DisconnectSimPanel({
  activeSerial,
  dropMode,
  dropSeconds,
  cycles,
  gapSeconds,
  dropRunning,
  dropEvent,
  onDropModeChange,
  onDropSecondsChange,
  onCyclesChange,
  onGapSecondsChange,
  onStartDrop,
  onStopDrop,
}: DisconnectSimPanelProps) {
  return (
    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
          <Unplug className="h-3.5 w-3.5 text-rose-500" />
          Sudden Disconnect &amp; Reconnect
        </h4>
        <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
          Emulator + Real Device
        </span>
      </div>

      {/* Mode selector */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {DROP_MODES.map((m) => {
          const active = dropMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={dropRunning}
              onClick={() => onDropModeChange(m.id)}
              title={m.desc}
              className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                active
                  ? "border-rose-500 bg-rose-500 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:border-rose-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* One-click quick drop buttons */}
      <div className="mt-3">
        <div className="mb-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
          One-Click Drop &amp; Auto-Reconnect
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_DROP_SECONDS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={!activeSerial || dropRunning}
              onClick={() => {
                onDropSecondsChange(String(s));
                onStartDrop(s);
              }}
              className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition-colors hover:border-rose-400 hover:text-rose-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-rose-500 dark:hover:text-rose-400"
            >
              Drop {s}s
            </button>
          ))}
        </div>
      </div>

      {/* Custom cycle config */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium text-zinc-500">
            Drop (sec)
          </span>
          <input
            type="number"
            min="0.2"
            max="120"
            step="0.5"
            value={dropSeconds}
            disabled={dropRunning}
            onChange={(e) => onDropSecondsChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-rose-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium text-zinc-500">
            Cycles
          </span>
          <input
            type="number"
            min="1"
            max="20"
            step="1"
            value={cycles}
            disabled={dropRunning}
            onChange={(e) => onCyclesChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-rose-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium text-zinc-500">
            Gap (sec)
          </span>
          <input
            type="number"
            min="0.5"
            max="60"
            step="0.5"
            value={gapSeconds}
            disabled={dropRunning}
            onChange={(e) => onGapSecondsChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-rose-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
      </div>

      <div className="mt-3 flex items-center gap-2">
        {!dropRunning ? (
          <button
            type="button"
            disabled={!activeSerial}
            onClick={() => onStartDrop()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-600 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Run Drop Test
          </button>
        ) : (
          <button
            type="button"
            onClick={onStopDrop}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-200 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            <Square className="h-3.5 w-3.5" />
            Stop &amp; Restore
          </button>
        )}
      </div>

      {/* Live status banner */}
      {dropEvent && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium ${
            dropEvent.stage === "dropping"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : dropEvent.stage === "reconnecting" || dropEvent.stage === "waiting"
                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : dropEvent.stage === "error"
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {dropEvent.stage === "dropping" || dropEvent.stage === "reconnecting" ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : dropEvent.stage === "error" ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Info className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">{dropEvent.message}</span>
        </div>
      )}
    </div>
  );
}
