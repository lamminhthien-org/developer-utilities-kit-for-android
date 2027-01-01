import { Zap } from "lucide-react";
import { SPAM_PRESETS } from "./macroUtils";

interface SpamBurstPanelProps {
  targetX: number | string;
  targetY: number | string;
  spamCount: string;
  spamWindowMs: string;
  computedSpamInterval: number;
  onSpamCountChange: (value: string) => void;
  onSpamWindowMsChange: (value: string) => void;
  onAddSpamBurst: () => void;
}

export function SpamBurstPanel({
  targetX,
  targetY,
  spamCount,
  spamWindowMs,
  computedSpamInterval,
  onSpamCountChange,
  onSpamWindowMsChange,
  onAddSpamBurst,
}: SpamBurstPanelProps) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/20">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
          <Zap className="h-3.5 w-3.5" />
          Spam Click / Debounce Test
        </div>
        <span className="font-mono text-[10px] text-rose-600/80 dark:text-rose-400/80">
          ({targetX}, {targetY})
        </span>
      </div>
      <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400">
        Generate rapid taps at the selected point to test double-click,
        debounce, or duplicate order guards.
      </p>

      {/* Quick Presets */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {SPAM_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              onSpamCountChange(String(p.count));
              onSpamWindowMsChange(String(p.windowMs));
            }}
            className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-zinc-900 dark:text-rose-300 dark:hover:bg-rose-900/40"
            title={p.desc}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-2.5 flex items-end gap-2">
        <div className="flex-1">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Clicks
          </label>
          <input
            type="number"
            min={2}
            max={50}
            value={spamCount}
            onChange={(e) => onSpamCountChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            In Window (ms)
          </label>
          <input
            type="number"
            min={0}
            max={30000}
            step={50}
            value={spamWindowMs}
            onChange={(e) => onSpamWindowMsChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <button
          type="button"
          onClick={onAddSpamBurst}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-rose-700"
        >
          <Zap className="h-3.5 w-3.5" />
          Add Burst
        </button>
      </div>
      <div className="mt-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
        Interval: ~{computedSpamInterval}ms between each tap
      </div>
    </div>
  );
}
