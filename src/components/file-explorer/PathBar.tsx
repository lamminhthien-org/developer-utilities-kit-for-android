import { ArrowUp, ChevronRight } from "lucide-react";
import { getParentPath, type ExplorerMode } from "./utils";

interface PathBarProps {
  mode: ExplorerMode;
  currentPath: string;
  pathInput: string;
  onPathInputChange: (value: string) => void;
  onNavigate: (targetPath: string) => void;
  selectedPackage: string | null;
  canGoUp: boolean;
  breadcrumbs: Array<{ label: string; path: string }>;
  shortcuts: Array<{ label: string; path: string }>;
}

export function PathBar({
  mode,
  currentPath,
  pathInput,
  onPathInputChange,
  onNavigate,
  selectedPackage,
  canGoUp,
  breadcrumbs,
  shortcuts,
}: PathBarProps) {
  const sandboxDisabled = mode === "sandbox" && !selectedPackage;

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
      {/* Quick shortcut pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium text-zinc-400">
          Shortcuts:
        </span>
        {shortcuts.map((sc) => {
          const active = currentPath === sc.path;
          return (
            <button
              key={sc.path}
              type="button"
              disabled={sandboxDisabled}
              onClick={() => onNavigate(sc.path)}
              className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] transition-colors disabled:opacity-40 ${
                active
                  ? "bg-emerald-500/15 font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              }`}
            >
              {sc.label}
            </button>
          );
        })}
      </div>

      {/* Manual path input + Up + Go */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onNavigate(pathInput);
        }}
        className="flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => onNavigate(getParentPath(currentPath, mode))}
          disabled={!canGoUp || sandboxDisabled}
          title="Go up one directory"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <input
          type="text"
          value={pathInput}
          onChange={(e) => onPathInputChange(e.target.value)}
          disabled={sandboxDisabled}
          placeholder={mode === "device" ? "/sdcard" : ". or shared_prefs"}
          className="h-8 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={sandboxDisabled}
          className="h-8 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Go
        </button>
      </form>

      {/* Breadcrumbs */}
      <div className="flex flex-wrap items-center gap-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <span key={`${crumb.path}-${idx}`} className="inline-flex items-center gap-0.5">
              {idx > 0 && <ChevronRight className="h-3 w-3 text-zinc-400" />}
              <button
                type="button"
                disabled={isLast || sandboxDisabled}
                onClick={() => onNavigate(crumb.path)}
                className={`rounded px-1 py-0.5 font-mono transition-colors ${
                  isLast
                    ? "font-semibold text-zinc-900 dark:text-zinc-100"
                    : "hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                {crumb.label}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}
