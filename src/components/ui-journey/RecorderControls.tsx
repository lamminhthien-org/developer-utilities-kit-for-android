import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CornerDownLeft,
  Home,
  RefreshCw,
  StickyNote,
} from "lucide-react";
import type { ScrollDirection } from "./types";

interface RecorderControlsProps {
  disabled: boolean;
  nextNote: string;
  onChangeNote: (val: string) => void;
  onQuickScroll: (dir: Exclude<ScrollDirection, "custom">) => void;
  onBack: () => void;
  onHome: () => void;
  onRefresh: () => void;
}

export function RecorderControls({
  disabled,
  nextNote,
  onChangeNote,
  onQuickScroll,
  onBack,
  onHome,
  onRefresh,
}: RecorderControlsProps) {
  return (
    <div className="space-y-2 border-t border-zinc-200 p-2.5 dark:border-zinc-800">
      <div className="relative">
        <StickyNote className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-amber-500" />
        <input
          type="text"
          value={nextNote}
          onChange={(e) => onChangeNote(e.target.value)}
          placeholder="Optional note for next tap / scroll / Back…"
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-7 pr-2.5 text-[11px] text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
        />
      </div>

      {/* Quick 4-way Scroll buttons */}
      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onQuickScroll("down")}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-1 text-[10px] font-medium text-cyan-700 transition-colors hover:bg-cyan-500/20 disabled:opacity-45 dark:text-cyan-300"
          title="Scroll down (swipe up) & capture next screen"
        >
          <ArrowDown className="h-3 w-3" />
          Down
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onQuickScroll("up")}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-1 text-[10px] font-medium text-cyan-700 transition-colors hover:bg-cyan-500/20 disabled:opacity-45 dark:text-cyan-300"
          title="Scroll up (swipe down) & capture next screen"
        >
          <ArrowUp className="h-3 w-3" />
          Up
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onQuickScroll("left")}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-1 text-[10px] font-medium text-cyan-700 transition-colors hover:bg-cyan-500/20 disabled:opacity-45 dark:text-cyan-300"
          title="Swipe left & capture next screen"
        >
          <ArrowLeft className="h-3 w-3" />
          Left
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onQuickScroll("right")}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-1 text-[10px] font-medium text-cyan-700 transition-colors hover:bg-cyan-500/20 disabled:opacity-45 dark:text-cyan-300"
          title="Swipe right & capture next screen"
        >
          <ArrowRight className="h-3 w-3" />
          Right
        </button>
      </div>

      {/* Hardware Navigation Controls */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={onBack}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-45 dark:text-amber-400"
          title="Send Android Back (KEYCODE_BACK) & return to previous screen node"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
          Back
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={onHome}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          title="Send Android Home (KEYCODE_HOME)"
        >
          <Home className="h-3.5 w-3.5" />
          Home
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={onRefresh}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          title="Re-capture current device screen without adding a step"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>
    </div>
  );
}
