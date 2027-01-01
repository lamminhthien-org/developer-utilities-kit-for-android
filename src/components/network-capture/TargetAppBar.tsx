import { Play, RefreshCw, Square } from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppPackage } from "../../lib/types";

interface TargetAppBarProps {
  apps: AppPackage[];
  activeSerial: string | null;
  targetPackage: string | null;
  includeSystem: boolean;
  loadingApps: boolean;
  appActionBusy: boolean;
  onTargetPackageChange: (pkg: string | null) => void;
  onIncludeSystemChange: (checked: boolean) => void;
  onRefreshApps: () => void;
  onLaunchTargetApp: () => void;
  onForceStopTargetApp: () => void;
}

export function TargetAppBar({
  apps,
  activeSerial,
  targetPackage,
  includeSystem,
  loadingApps,
  appActionBusy,
  onTargetPackageChange,
  onIncludeSystemChange,
  onRefreshApps,
  onLaunchTargetApp,
  onForceStopTargetApp,
}: TargetAppBarProps) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[260px] flex-1 items-center gap-2">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Target App
          </span>
          <AppSelector
            apps={apps}
            value={targetPackage}
            onChange={onTargetPackageChange}
            disabled={!activeSerial || loadingApps}
            allLabel="— All Device Traffic —"
            className="w-full"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={includeSystem}
            onChange={(e) => onIncludeSystemChange(e.target.checked)}
            className="rounded border-zinc-300 text-emerald-500 focus:ring-emerald-500"
          />
          System apps
        </label>

        <button
          type="button"
          disabled={!activeSerial || loadingApps}
          onClick={onRefreshApps}
          title="Refresh installed apps"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingApps ? "animate-spin" : ""}`} />
        </button>

        {targetPackage && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!activeSerial || appActionBusy}
              onClick={onLaunchTargetApp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
            >
              <Play className="h-3 w-3 fill-current" />
              Launch
            </button>
            <button
              type="button"
              disabled={!activeSerial || appActionBusy}
              onClick={onForceStopTargetApp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          </div>
        )}
      </div>

      {targetPackage && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Android&apos;s global HTTP proxy routes all device traffic through the proxy — strict per-app filtering isn&apos;t supported without a VPN/root helper. Use{" "}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">Stop</span> and{" "}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">Launch</span> to capture a fresh session for{" "}
          <code className="font-mono text-zinc-700 dark:text-zinc-300">{targetPackage}</code>.
        </p>
      )}
    </div>
  );
}
