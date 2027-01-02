import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Copy,
  Download,
  LayoutGrid,
  Loader2,
  Maximize2,
  Trash2,
  Upload,
} from "lucide-react";

interface JourneyToolbarProps {
  activeSerial: string | null;
  hasNodes: boolean;
  nodeCount: number;
  edgeCount: number;
  isBusy: boolean;
  settleDelayMs: number;
  mergeRevisitedScreens: boolean;
  drawBackEdges: boolean;
  onStartFresh: () => void;
  onSetSettleDelayMs: (ms: number) => void;
  onToggleMergeRevisited: (val: boolean) => void;
  onToggleDrawBackEdges: (val: boolean) => void;
  onAutoLayout: () => void;
  onFitView: () => void;
  onCopyMermaid: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onReset: () => void;
}

export function JourneyToolbar({
  activeSerial,
  hasNodes,
  nodeCount,
  edgeCount,
  isBusy,
  settleDelayMs,
  mergeRevisitedScreens,
  drawBackEdges,
  onStartFresh,
  onSetSettleDelayMs,
  onToggleMergeRevisited,
  onToggleDrawBackEdges,
  onAutoLayout,
  onFitView,
  onCopyMermaid,
  onExportJson,
  onImportJson,
  onReset,
}: JourneyToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onStartFresh}
          disabled={isBusy || !activeSerial}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          {hasNodes ? "New Journey" : "Capture Start Screen"}
        </button>

        {hasNodes && (
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {nodeCount} screen{nodeCount === 1 ? "" : "s"} · {edgeCount} arrow
            {edgeCount === 1 ? "" : "s"}
          </span>
        )}

        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
          <span className="text-zinc-500">Wait</span>
          <select
            value={settleDelayMs}
            onChange={(e) => onSetSettleDelayMs(Number(e.target.value))}
            className="bg-transparent font-medium text-zinc-800 outline-none dark:text-zinc-200"
            title="Delay after tapping before capturing the next screen"
          >
            <option value={400}>400ms</option>
            <option value={800}>800ms</option>
            <option value={1200}>1.2s</option>
            <option value={1800}>1.8s</option>
          </select>
        </div>

        <label
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700 select-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
          title="Reuse existing screen node when Back or Tap returns to a previously captured screen"
        >
          <input
            type="checkbox"
            checked={mergeRevisitedScreens}
            onChange={(e) => onToggleMergeRevisited(e.target.checked)}
            className="h-3 w-3 accent-emerald-600"
          />
          Merge revisited
        </label>

        <label
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700 select-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
          title="Draw dashed amber arrows when pressing Back"
        >
          <input
            type="checkbox"
            checked={drawBackEdges}
            onChange={(e) => onToggleDrawBackEdges(e.target.checked)}
            className="h-3 w-3 accent-amber-500"
          />
          Back arrows
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onAutoLayout}
          disabled={!hasNodes}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Auto-arrange screen nodes into a clean left-to-right tree"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          Auto Layout
        </button>

        <button
          type="button"
          onClick={onFitView}
          disabled={!hasNodes}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Fit all screens into view"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onCopyMermaid}
          disabled={!hasNodes}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Copy Markdown + Mermaid flowchart to clipboard"
        >
          <Copy className="h-3.5 w-3.5" />
          Mermaid
        </button>

        <button
          type="button"
          onClick={onExportJson}
          disabled={!hasNodes}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Export journey graph & notes as JSON"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Import a saved journey JSON"
        >
          <Upload className="h-3.5 w-3.5" />
          Import
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportJson(file);
            e.target.value = "";
          }}
        />

        {hasNodes && (
          <button
            type="button"
            onClick={() => {
              if (confirmReset) {
                setConfirmReset(false);
                onReset();
              } else {
                setConfirmReset(true);
              }
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
              confirmReset
                ? "border-rose-500 bg-rose-600 text-white hover:bg-rose-500"
                : "border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
            }`}
            title={confirmReset ? "Click again to confirm clearing journey" : "Clear entire journey graph"}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {confirmReset && <span>Confirm?</span>}
          </button>
        )}
      </div>
    </div>
  );
}
