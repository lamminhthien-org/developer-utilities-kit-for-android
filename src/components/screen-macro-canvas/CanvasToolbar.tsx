import {
  Camera,
  Loader2,
  MousePointerClick,
  MoveRight,
  RefreshCw,
  Zap,
} from "lucide-react";
import type { CanvasToolMode } from "../ScreenMacroCanvas";

interface CanvasToolbarProps {
  activeSerial: string | null;
  isCapturing: boolean;
  autoRefresh: boolean;
  toolMode: CanvasToolMode;
  onChangeToolMode: (mode: CanvasToolMode) => void;
  onToggleAutoRefresh: () => void;
  onCapture: () => void;
}

export function CanvasToolbar({
  activeSerial,
  isCapturing,
  autoRefresh,
  toolMode,
  onChangeToolMode,
  onToggleAutoRefresh,
  onCapture,
}: CanvasToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
      <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
        <button
          type="button"
          onClick={() => onChangeToolMode("tap")}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            toolMode === "tap"
              ? "bg-white text-emerald-700 shadow-sm dark:bg-zinc-900 dark:text-emerald-400"
              : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          }`}
          title="Click on preview to add a Tap step"
        >
          <MousePointerClick className="h-3 w-3" />
          Tap
        </button>
        <button
          type="button"
          onClick={() => onChangeToolMode("spam")}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            toolMode === "spam"
              ? "bg-white text-rose-600 shadow-sm dark:bg-zinc-900 dark:text-rose-400"
              : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          }`}
          title="Pick a target point to generate rapid spam clicks"
        >
          <Zap className="h-3 w-3" />
          Spam
        </button>
        <button
          type="button"
          onClick={() => onChangeToolMode("swipe")}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            toolMode === "swipe"
              ? "bg-white text-amber-600 shadow-sm dark:bg-zinc-900 dark:text-amber-400"
              : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          }`}
          title="Click and drag on preview to draw a Swipe step"
        >
          <MoveRight className="h-3 w-3" />
          Swipe
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onToggleAutoRefresh}
          disabled={!activeSerial}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition disabled:opacity-40 ${
            autoRefresh
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
          title="Auto-refresh preview every 2 seconds"
        >
          <RefreshCw
            className={`h-3 w-3 ${autoRefresh && isCapturing ? "animate-spin" : ""}`}
          />
          Auto
        </button>
        <button
          type="button"
          onClick={onCapture}
          disabled={!activeSerial || isCapturing}
          className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {isCapturing ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Camera className="h-3 w-3" />
          )}
          Capture
        </button>
      </div>
    </div>
  );
}
