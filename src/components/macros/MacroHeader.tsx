import { Circle, Code2, Download, Square, Terminal, Upload } from "lucide-react";

interface MacroHeaderProps {
  activeSerial: string | null;
  isRecording: boolean;
  onImport: () => void;
  onExport: () => void;
  onOpenInspector: (tab: "json" | "shell") => void;
  onToggleRecord: () => void;
}

export function MacroHeader({
  activeSerial,
  isRecording,
  onImport,
  onExport,
  onOpenInspector,
  onToggleRecord,
}: MacroHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Visual Macro Builder
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Capture device screen, click/draw taps, spam bursts &amp; swipes, and
          pause between steps — no recording required.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onImport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Upload className="h-3.5 w-3.5" />
          Import
        </button>
        <button
          type="button"
          onClick={onExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>
        <button
          type="button"
          onClick={() => onOpenInspector("shell")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Terminal className="h-3.5 w-3.5" />
          Commands
        </button>
        <button
          type="button"
          onClick={() => onOpenInspector("json")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Code2 className="h-3.5 w-3.5" />
          JSON
        </button>
        <button
          type="button"
          onClick={onToggleRecord}
          disabled={!activeSerial}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white shadow-sm disabled:opacity-50 ${
            isRecording
              ? "animate-pulse bg-red-600 hover:bg-red-700"
              : "bg-red-500 hover:bg-red-600"
          }`}
        >
          {isRecording ? (
            <Square className="h-3.5 w-3.5" />
          ) : (
            <Circle className="h-3.5 w-3.5 fill-current" />
          )}
          {isRecording ? "Stop Rec" : "Record"}
        </button>
      </div>
    </div>
  );
}
