import { AlertTriangle, Download, Play, Square, Trash2 } from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { LogcatBuffer } from "./constants";
import { LogcatFilterBar } from "./LogcatFilterBar";
import { LogcatViewer } from "./LogcatViewer";
import type { LogcatState } from "./useLogcat";

interface LogcatPanelProps {
  activeSerial: string | null;
  targetPackage: string | null;
  setTargetPackage: (pkg: string | null) => void;
  logcat: LogcatState;
}

export function LogcatPanel({
  activeSerial,
  targetPackage,
  setTargetPackage,
  logcat,
}: LogcatPanelProps) {
  const {
    apps,
    includeSystem,
    setIncludeSystem,
    buffer,
    setBuffer,
    streaming,
    filteredLogs,
    handleToggleStream,
    handleLoadCrashBuffer,
    handleClearDeviceLogcat,
    handleExportLogs,
  } = logcat;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Logcat Controls */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        <AppSelector
          apps={apps}
          value={targetPackage}
          onChange={setTargetPackage}
          disabled={!activeSerial}
          allLabel="All Apps"
          className="min-w-[180px] max-w-[260px] flex-1"
        />

        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-zinc-500">
          <input
            type="checkbox"
            checked={includeSystem}
            onChange={(e) => setIncludeSystem(e.target.checked)}
            className="rounded border-zinc-300 text-emerald-500"
          />
          Sys
        </label>

        <select
          value={buffer}
          onChange={(e) => setBuffer(e.target.value as LogcatBuffer)}
          className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
        >
          <option value="all">Buffer: All</option>
          <option value="main">Main</option>
          <option value="crash">Crash</option>
          <option value="system">System</option>
          <option value="events">Events</option>
        </select>

        <button
          type="button"
          onClick={() => void handleToggleStream()}
          disabled={!activeSerial}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 ${
            streaming ? "bg-red-500 hover:bg-red-600" : "bg-emerald-500 hover:bg-emerald-600"
          }`}
        >
          {streaming ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {streaming ? "Stop" : "Start"}
        </button>

        <button
          type="button"
          onClick={() => void handleLoadCrashBuffer()}
          disabled={!activeSerial}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-950/70"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Load Crash Log
        </button>

        <button
          type="button"
          onClick={() => void handleClearDeviceLogcat()}
          disabled={!activeSerial}
          title="Clear device logcat buffer"
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-red-500 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleExportLogs}
          disabled={filteredLogs.length === 0}
          title="Export visible logs"
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
      </div>

      <LogcatFilterBar logcat={logcat} />
      <LogcatViewer targetPackage={targetPackage} logcat={logcat} />
    </div>
  );
}
