import {
  Camera,
  Copy,
  Download,
  Grid,
  Layers,
  Loader2,
  ScanText,
  Sparkles,
} from "lucide-react";
import type { UiDebugFlags, UiSnapshot } from "../../lib/types";

interface InspectorToolbarProps {
  activeSerial: string | null;
  snapshot: UiSnapshot | null;
  debugFlags: UiDebugFlags;
  capturing: boolean;
  scanningOcr: boolean;
  updatingFlags: boolean;
  onCapture: () => void;
  onRunOcr: () => void;
  onToggleLayoutBounds: () => void;
  onChangeOverdraw: (mode: string) => void;
  onOpenGenerator: () => void;
  onCopyXml: () => void;
  onExportXml: () => void;
}

export function InspectorToolbar({
  activeSerial,
  snapshot,
  debugFlags,
  capturing,
  scanningOcr,
  updatingFlags,
  onCapture,
  onRunOcr,
  onToggleLayoutBounds,
  onChangeOverdraw,
  onOpenGenerator,
  onCopyXml,
  onExportXml,
}: InspectorToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
          <Layers className="h-4.5 w-4.5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              UI Layout Inspector
            </h1>
            {snapshot && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {snapshot.nodeCount} nodes
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Capture live view hierarchy (`uiautomator dump`), inspect bounds, copy selectors, and toggle layout debug flags.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCapture}
          disabled={capturing || !activeSerial}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
        >
          {capturing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          Capture UI
        </button>

        <button
          type="button"
          onClick={onRunOcr}
          disabled={scanningOcr || !snapshot}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-amber-500 disabled:opacity-45"
          title="Detect text bounding boxes on the screenshot using bundled PaddleOCR / RapidOCR (ONNX)"
        >
          {scanningOcr ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ScanText className="h-3.5 w-3.5" />
          )}
          {scanningOcr ? "Scanning…" : "Detect Text (OCR)"}
        </button>

        <button
          type="button"
          onClick={onToggleLayoutBounds}
          disabled={updatingFlags || !activeSerial}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
            debugFlags.layoutBounds
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          }`}
          title="Toggle Android debug.layout property"
        >
          <Grid className="h-3.5 w-3.5" />
          Layout Bounds
        </button>

        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            GPU Overdraw
          </span>
          <select
            value={debugFlags.overdraw === "false" ? "false" : "show"}
            onChange={(e) => onChangeOverdraw(e.target.value)}
            disabled={updatingFlags || !activeSerial}
            className="bg-transparent text-xs font-medium text-zinc-800 outline-none disabled:opacity-50 dark:text-zinc-200"
          >
            <option value="false">Off</option>
            <option value="show">Show</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenGenerator}
          disabled={!snapshot}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-400"
          title="Generate JSON instructions, ADB commands, Markdown doc, or Appium + Cucumber tests"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Generate
        </button>

        <button
          type="button"
          onClick={onCopyXml}
          disabled={!snapshot?.rawXml}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title="Copy raw XML to clipboard"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy XML
        </button>

        <button
          type="button"
          onClick={onExportXml}
          disabled={!snapshot?.rawXml}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export XML
        </button>
      </div>
    </div>
  );
}
