import {
  Activity,
  Eraser,
  Loader2,
  Package,
  Play,
  ScrollText,
  Square,
  Trash2,
} from "lucide-react";
import { api } from "../../lib/tauri";
import type { AppPackage } from "../../lib/types";

type PkgActionRunner = (
  pkg: string,
  label: string,
  fn: () => Promise<{ success: boolean; message: string; stderr: string }>,
  refresh?: boolean,
) => Promise<void>;

interface PackageListProps {
  activeSerial: string | null;
  packagesCount: number;
  filtered: AppPackage[];
  loading: boolean;
  busyPkg: string | null;
  onOpenMonitor: (pkg: string) => void;
  onOpenLogs: (pkg: string) => void;
  onRunAction: PkgActionRunner;
}

export function PackageList({
  activeSerial,
  packagesCount,
  filtered,
  loading,
  busyPkg,
  onOpenMonitor,
  onOpenLogs,
  onRunAction,
}: PackageListProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      {loading && packagesCount === 0 ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
          Loading packages…
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Package className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? "No packages match your filter."
              : "Connect and select a device to view installed apps."}
          </p>
        </div>
      ) : (
        <div className="max-h-[460px] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/80">
          {filtered.map((pkg) => {
            const busy = busyPkg === pkg.packageName;
            return (
              <div
                key={pkg.packageName}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {pkg.packageName}
                    </span>
                    {pkg.isSystem && (
                      <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                        system
                      </span>
                    )}
                  </div>
                  {pkg.apkPath && (
                    <p className="truncate font-mono text-[10px] text-zinc-400">
                      {pkg.apkPath}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy || !activeSerial}
                    onClick={() => onOpenMonitor(pkg.packageName)}
                    title="Monitor app CPU & RAM"
                    className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-500/20 disabled:opacity-40 dark:text-violet-400"
                  >
                    <Activity className="h-3 w-3" />
                    Monitor
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeSerial}
                    onClick={() => onOpenLogs(pkg.packageName)}
                    title="View app logcat & crash logs"
                    className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-500/20 disabled:opacity-40 dark:text-sky-400"
                  >
                    <ScrollText className="h-3 w-3" />
                    Logs
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeSerial}
                    onClick={() =>
                      void onRunAction(
                        pkg.packageName,
                        "Launch",
                        () => api.launchAppPackage(activeSerial!, pkg.packageName),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-400"
                  >
                    <Play className="h-3 w-3" />
                    Launch
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeSerial}
                    onClick={() =>
                      void onRunAction(
                        pkg.packageName,
                        "Force Stop",
                        () => api.forceStopApp(activeSerial!, pkg.packageName),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeSerial}
                    onClick={() =>
                      void onRunAction(
                        pkg.packageName,
                        "Clear Data",
                        () => api.clearAppData(activeSerial!, pkg.packageName),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-amber-200 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-40 dark:border-amber-900/50 dark:text-amber-400 dark:hover:bg-amber-950/40"
                  >
                    <Eraser className="h-3 w-3" />
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeSerial}
                    onClick={() =>
                      void onRunAction(
                        pkg.packageName,
                        "Uninstall",
                        () => api.uninstallApp(activeSerial!, pkg.packageName),
                        true,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3 w-3" />
                    Uninstall
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
