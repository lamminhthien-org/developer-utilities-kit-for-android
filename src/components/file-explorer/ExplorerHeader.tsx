import {
  FolderOpen,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  Upload,
} from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppPackage } from "../../lib/types";
import type { ExplorerMode } from "./utils";

interface ExplorerHeaderProps {
  activeSerial: string | null;
  mode: ExplorerMode;
  onModeChange: (mode: ExplorerMode) => void;
  pushing: boolean;
  onPush: () => void;
  loadingList: boolean;
  onRefresh: () => void;
  apps: AppPackage[];
  loadingApps: boolean;
  includeSystemApps: boolean;
  onIncludeSystemAppsChange: (checked: boolean) => void;
  selectedPackage: string | null;
  onSelectPackage: (pkg: string | null) => void;
  onReloadApps: () => void;
}

export function ExplorerHeader({
  activeSerial,
  mode,
  onModeChange,
  pushing,
  onPush,
  loadingList,
  onRefresh,
  apps,
  loadingApps,
  includeSystemApps,
  onIncludeSystemAppsChange,
  selectedPackage,
  onSelectPackage,
  onReloadApps,
}: ExplorerHeaderProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <FolderOpen className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              File Explorer &amp; App Sandbox
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Browse device storage or inspect debuggable app sandboxes via{" "}
              <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-zinc-800">
                run-as
              </code>
              .
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => onModeChange("device")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                mode === "device"
                  ? "bg-emerald-500 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Device Storage
            </button>
            <button
              type="button"
              onClick={() => onModeChange("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                mode === "sandbox"
                  ? "bg-emerald-500 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              App Sandbox
            </button>
          </div>

          {mode === "device" && (
            <button
              type="button"
              onClick={onPush}
              disabled={!activeSerial || pushing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
            >
              {pushing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              Push File
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={!activeSerial || loadingList || (mode === "sandbox" && !selectedPackage)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {!activeSerial && (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
          Connect and select an Android device to browse files.
        </div>
      )}

      {activeSerial && mode === "sandbox" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex min-w-[260px] flex-1 items-center gap-2">
            <span className="shrink-0 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Package:
            </span>
            <AppSelector
              apps={apps}
              value={selectedPackage}
              onChange={onSelectPackage}
              disabled={loadingApps}
              allLabel="Select an app…"
              placeholder="Search installed packages…"
              className="w-full max-w-md"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={includeSystemApps}
              onChange={(e) => onIncludeSystemAppsChange(e.target.checked)}
              className="rounded border-zinc-300 accent-emerald-600 dark:border-zinc-700"
            />
            Include system apps
          </label>
          <button
            type="button"
            onClick={onReloadApps}
            disabled={loadingApps}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3 w-3 ${loadingApps ? "animate-spin" : ""}`} />
            Reload Apps
          </button>
        </div>
      )}
    </>
  );
}
