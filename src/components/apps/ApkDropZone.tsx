import { FolderOpen, Loader2, Upload } from "lucide-react";

interface ApkDropZoneProps {
  activeSerial: string | null;
  installing: boolean;
  dragActive: boolean;
  onDragActiveChange: (active: boolean) => void;
  onDrop: (e: React.DragEvent) => void;
  onBrowse: () => void;
}

export function ApkDropZone({
  activeSerial,
  installing,
  dragActive,
  onDragActiveChange,
  onDrop,
  onBrowse,
}: ApkDropZoneProps) {
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        onDragActiveChange(true);
      }}
      onDragLeave={() => onDragActiveChange(false)}
      onDrop={onDrop}
      className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors sm:flex-row sm:justify-between sm:text-left ${
        dragActive
          ? "border-emerald-500 bg-emerald-500/10"
          : "border-zinc-300 bg-white dark:border-zinc-800 dark:bg-zinc-900/60"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          {installing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {installing ? "Installing package…" : "Install APK / APKS"}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Drag and drop an <code className="font-mono">.apk</code> or{" "}
            <code className="font-mono">.apks</code> file here, or browse.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onBrowse}
        disabled={!activeSerial || installing}
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50 sm:mt-0"
      >
        <FolderOpen className="h-3.5 w-3.5" />
        Browse APK
      </button>
    </div>
  );
}
