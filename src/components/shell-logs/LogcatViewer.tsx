import { Filter, FilterX } from "lucide-react";
import { LEVEL_BADGE, LEVEL_META, type LevelFilter } from "./constants";
import type { LogcatState } from "./useLogcat";

interface LogcatViewerProps {
  targetPackage: string | null;
  logcat: LogcatState;
}

export function LogcatViewer({ targetPackage, logcat }: LogcatViewerProps) {
  const {
    logs,
    filteredLogs,
    streaming,
    logListRef,
    logEndRef,
    selectionMenu,
    setSelectionMenu,
    selectionMenuRef,
    updateSelectionMenu,
    handleFilterBySelection,
    handleExcludeSelection,
  } = logcat;

  return (
    <>
      {/* Logcat Output */}
      <div className="flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2 text-[10px] text-zinc-400">
          <span>
            Showing {filteredLogs.length} / {logs.length} lines
            {targetPackage ? ` • App: ${targetPackage}` : ""}
          </span>
          <span className={streaming ? "text-emerald-400" : "text-zinc-500"}>
            {streaming ? "● LIVE" : "○ IDLE"}
          </span>
        </div>
        <div
          ref={logListRef}
          onMouseUp={updateSelectionMenu}
          onKeyUp={updateSelectionMenu}
          onScroll={() => {
            if (selectionMenu) setSelectionMenu(null);
          }}
          className="flex-1 overflow-y-auto"
        >
          {filteredLogs.length === 0 ? (
            <div className="p-6 text-center font-sans text-xs text-zinc-500">
              No log entries yet. Click <strong className="text-zinc-300">Start</strong> to stream live logcat or{" "}
              <strong className="text-red-400">Load Crash Log</strong> to inspect crashes.
            </div>
          ) : (
            <div className="divide-y divide-zinc-900">
              {filteredLogs.map((l) => (
                <div
                  key={l.id}
                  className={`flex items-start gap-2 px-3 py-1 hover:bg-zinc-900/70 ${
                    l.isCrash ? "border-l-2 border-red-500 bg-red-950/25" : ""
                  }`}
                >
                  <span className="shrink-0 text-zinc-500">{l.timestamp}</span>
                  <span
                    title={
                      LEVEL_META[l.level as LevelFilter]?.description ??
                      `Log level: ${l.level}`
                    }
                    className={`w-14 shrink-0 rounded px-1.5 py-0.5 text-center text-[9px] font-bold ${
                      LEVEL_BADGE[l.level] ?? LEVEL_BADGE.D
                    }`}
                  >
                    {LEVEL_META[l.level as LevelFilter]?.label.toUpperCase() ?? l.level}
                  </span>
                  {l.isCrash && (
                    <span className="shrink-0 rounded bg-red-600 px-1 py-0.5 text-[9px] font-bold text-white">
                      CRASH
                    </span>
                  )}
                  <span className="w-36 shrink-0 truncate text-sky-400" title={l.tag}>
                    {l.tag}
                  </span>
                  <span
                    className={`min-w-0 flex-1 whitespace-pre-wrap break-all ${
                      l.isCrash
                        ? "text-red-200"
                        : l.level === "E" || l.level === "F"
                          ? "text-red-300"
                          : l.level === "W"
                            ? "text-amber-300"
                            : "text-zinc-300"
                    }`}
                  >
                    {l.message}
                  </span>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          )}
        </div>
      </div>

      {selectionMenu && (
        <div
          ref={selectionMenuRef}
          style={{ top: selectionMenu.top, left: selectionMenu.left }}
          className={`fixed z-50 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 p-1 shadow-xl ${
            selectionMenu.placeBelow ? "" : "-translate-y-full"
          }`}
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleFilterBySelection(selectionMenu.text)}
            title={`Filter logs containing "${selectionMenu.text}"`}
            className="inline-flex max-w-[200px] items-center gap-1.5 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-600"
          >
            <Filter className="h-3 w-3 shrink-0" />
            <span className="truncate">Filter</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleExcludeSelection(selectionMenu.text)}
            title={`Exclude logs containing "${selectionMenu.text}"`}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:border-red-500/60 hover:bg-red-500/20 hover:text-red-300"
          >
            <FilterX className="h-3 w-3 shrink-0" />
            Exclude
          </button>
        </div>
      )}
    </>
  );
}
