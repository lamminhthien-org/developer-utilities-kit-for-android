import {
  Activity,
  Download,
  Globe,
  Link2,
  Menu,
  Play,
  RefreshCw,
  RotateCw,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import type { MetroStatus } from "../../lib/types";
import type { DebugTab } from "./constants";

interface RnDebugHeaderProps {
  activeSerial: string | null;
  portInput: string;
  onPortInputChange: (value: string) => void;
  port: number;
  metroStatus: MetroStatus | null;
  probing: boolean;
  onProbeMetro: () => void;
  onReversePort: () => void;
  onReloadApp: () => void;
  onDevMenu: () => void;
  filterTag: string;
  onFilterTagChange: (value: string) => void;
  capturing: boolean;
  onStartCapture: () => void;
  onStopCapture: () => void;
  onClearLogs: () => void;
  onExportJson: () => void;
  hasData: boolean;
  subTab: DebugTab;
  onSubTabChange: (tab: DebugTab) => void;
  logCount: number;
  networkCount: number;
}

export function RnDebugHeader({
  activeSerial,
  portInput,
  onPortInputChange,
  port,
  metroStatus,
  probing,
  onProbeMetro,
  onReversePort,
  onReloadApp,
  onDevMenu,
  filterTag,
  onFilterTagChange,
  capturing,
  onStartCapture,
  onStopCapture,
  onClearLogs,
  onExportJson,
  hasData,
  subTab,
  onSubTabChange,
  logCount,
  networkCount,
}: RnDebugHeaderProps) {
  return (
    <>
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            React Native &amp; Metro Debug
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? `Debugging on ${activeSerial}`
              : "Select an active device to stream RN logs and trigger Metro actions."}
          </p>
        </div>

        {/* Metro Status Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Port
            </span>
            <input
              type="number"
              min={1}
              max={65535}
              value={portInput}
              onChange={(e) => onPortInputChange(e.target.value)}
              className="w-16 bg-transparent font-mono text-xs font-semibold text-zinc-900 outline-none dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={onProbeMetro}
              title="Re-check Metro status"
              className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <RefreshCw className={`h-3 w-3 ${probing ? "animate-spin" : ""}`} />
            </button>
          </div>

          <span
            title={metroStatus?.message}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              metroStatus?.running
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                metroStatus?.running ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
              }`}
            />
            {metroStatus?.running ? `Metro :${port} Live` : `Metro :${port} Offline`}
          </span>
        </div>
      </div>

      {/* Quick Actions & Capture Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70 lg:grid-cols-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeSerial}
            onClick={onReversePort}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
          >
            <Link2 className="h-3.5 w-3.5" />
            Reverse Port
          </button>

          <button
            type="button"
            disabled={!activeSerial}
            onClick={onReloadApp}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Reload App
          </button>

          <button
            type="button"
            disabled={!activeSerial}
            onClick={onDevMenu}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Menu className="h-3.5 w-3.5" />
            Dev Menu
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <input
            type="text"
            value={filterTag}
            onChange={(e) => onFilterTagChange(e.target.value)}
            placeholder="Tag / filter (optional)"
            className="min-w-[140px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 lg:max-w-[180px]"
          />

          {capturing ? (
            <button
              type="button"
              onClick={onStopCapture}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-red-600"
            >
              <Square className="h-3.5 w-3.5" />
              Stop Capture
            </button>
          ) : (
            <button
              type="button"
              disabled={!activeSerial}
              onClick={onStartCapture}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Start Capture
            </button>
          )}

          <button
            type="button"
            onClick={onClearLogs}
            title="Clear device logcat and UI entries"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>

          <button
            type="button"
            disabled={!hasData}
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onSubTabChange("console")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
              subTab === "console"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Console Logs
            <span className="rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
              {logCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSubTabChange("network")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
              subTab === "network"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Network Inspector
            <span className="rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
              {networkCount}
            </span>
          </button>
        </div>

        {capturing && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            <Activity className="h-3.5 w-3.5 animate-pulse" />
            Capturing live stream…
          </span>
        )}
      </div>
    </>
  );
}
