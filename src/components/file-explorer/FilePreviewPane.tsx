import {
  AlertTriangle,
  Copy,
  Download,
  FileCode,
  FileQuestion,
  Loader2,
} from "lucide-react";
import type { DeviceFileEntry, FilePreviewResult } from "../../lib/types";
import { detectFileKind, formatBytes } from "./utils";

interface FilePreviewPaneProps {
  selectedEntry: DeviceFileEntry | null;
  preview: FilePreviewResult | null;
  loadingPreview: boolean;
  previewError: string | null;
  displayedContent: string;
  pullingPath: string | null;
  onCopy: () => void;
  onPull: (entry: DeviceFileEntry) => void;
}

export function FilePreviewPane({
  selectedEntry,
  preview,
  loadingPreview,
  previewError,
  displayedContent,
  pullingPath,
  onCopy,
  onPull,
}: FilePreviewPaneProps) {
  const fileKind = selectedEntry ? detectFileKind(selectedEntry.name) : "other";

  return (
    <div className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-5 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <div className="flex min-w-0 items-center gap-1.5">
          <FileCode className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span className="truncate font-mono text-zinc-800 dark:text-zinc-200">
            {selectedEntry ? selectedEntry.name : "File Preview"}
          </span>
          {preview && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                preview.isBinary
                  ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  : fileKind === "xml"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    : fileKind === "json"
                      ? "bg-sky-500/15 text-sky-700 dark:text-sky-400"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {preview.isBinary ? "BINARY" : fileKind === "other" ? "TEXT" : fileKind}
            </span>
          )}
        </div>

        {selectedEntry && !selectedEntry.isDir && (
          <div className="flex shrink-0 items-center gap-1">
            {preview && !preview.isBinary && preview.content && (
              <button
                type="button"
                onClick={onCopy}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            )}
            <button
              type="button"
              onClick={() => onPull(selectedEntry)}
              disabled={pullingPath === selectedEntry.path}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {pullingPath === selectedEntry.path ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Download className="h-3 w-3" />
              )}
              Pull
            </button>
          </div>
        )}
      </div>

      {!selectedEntry ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-zinc-400">
          <FileCode className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
          <p>Select a file to preview its contents (up to 256 KB).</p>
        </div>
      ) : loadingPreview ? (
        <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Reading {selectedEntry.name}…
        </div>
      ) : previewError ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-red-500">
          <AlertTriangle className="mb-2 h-5 w-5" />
          <p className="break-all font-mono">{previewError}</p>
        </div>
      ) : preview?.isBinary ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
          <FileQuestion className="mb-2 h-7 w-7 text-zinc-300 dark:text-zinc-700" />
          <p className="font-medium text-zinc-700 dark:text-zinc-300">
            Binary file ({formatBytes(preview.sizeBytes)})
          </p>
          <p className="mt-1">
            Inline preview is unavailable for binary files (SQLite DBs, images, APKs). Use Pull to inspect locally.
          </p>
          <button
            type="button"
            onClick={() => onPull(selectedEntry)}
            disabled={pullingPath === selectedEntry.path}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Pull File
          </button>
        </div>
      ) : preview ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3 py-1 text-[10px] text-zinc-500 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-400">
            <span className="truncate font-mono" title={preview.path}>
              {preview.path}
            </span>
            <span className="shrink-0 font-mono">
              {formatBytes(preview.sizeBytes)}
              {preview.truncated ? " · truncated at 256 KB" : ""}
            </span>
          </div>
          <pre className="flex-1 overflow-auto whitespace-pre bg-zinc-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
            {displayedContent || "(empty file)"}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
