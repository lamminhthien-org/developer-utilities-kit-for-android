import { Play, Square } from "lucide-react";
import type { MacroPlaybackEvent } from "../../lib/types";

interface MacroPlaybackBarProps {
  name: string;
  loops: number;
  speed: number;
  estDurationMs: number;
  isPlaying: boolean;
  canPlay: boolean;
  playbackEvent: MacroPlaybackEvent | null;
  progressPct: number;
  onNameChange: (name: string) => void;
  onLoopsChange: (loops: number) => void;
  onSpeedChange: (speed: number) => void;
  onPlay: () => void;
  onStop: () => void;
}

export function MacroPlaybackBar({
  name,
  loops,
  speed,
  estDurationMs,
  isPlaying,
  canPlay,
  playbackEvent,
  progressPct,
  onNameChange,
  onLoopsChange,
  onSpeedChange,
  onPlay,
  onStop,
}: MacroPlaybackBarProps) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Macro name"
          className="min-w-[160px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-zinc-500">Loops</span>
          <input
            type="number"
            min={1}
            max={999}
            value={loops}
            onChange={(e) => onLoopsChange(Number(e.target.value) || 1)}
            className="w-14 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-zinc-500">Speed</span>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.1}
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="w-20 accent-emerald-500"
          />
          <span className="w-8 font-mono text-zinc-800 dark:text-zinc-200">
            {speed.toFixed(1)}x
          </span>
        </div>

        <span className="hidden rounded-md bg-zinc-100 px-2 py-1 font-mono text-[10px] text-zinc-500 sm:inline-block dark:bg-zinc-800 dark:text-zinc-400">
          ~{(estDurationMs / 1000).toFixed(2)}s / loop
        </span>

        {isPlaying ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-600"
          >
            <Square className="h-3.5 w-3.5" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={onPlay}
            disabled={!canPlay}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Play
          </button>
        )}
      </div>

      {/* Live Progress */}
      {playbackEvent && (
        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>
              {playbackEvent.message} (Loop {playbackEvent.currentLoop}/
              {playbackEvent.totalLoops})
            </span>
            <span className="font-mono">
              {playbackEvent.currentStep}/{playbackEvent.totalSteps} (
              {progressPct}%)
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
