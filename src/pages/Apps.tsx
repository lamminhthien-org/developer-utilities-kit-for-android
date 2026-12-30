import { useCallback, useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Activity,
  Eraser,
  FolderOpen,
  Loader2,
  Package,
  Play,
  RefreshCw,
  ScrollText,
  Search,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { AppPackage } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

export function AppsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);
  const openMonitorForApp = useUiStore((s) => s.openMonitorForApp);
  const openLogsForApp = useUiStore((s) => s.openLogsForApp);

  const [packages, setPackages] = useState<AppPackage[]>([]);
  const [includeSystem, setIncludeSystem] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [busyPkg, setBusyPkg] = useState<string | null>(null);
  const [lastInstalledPkg, setLastInstalledPkg] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    if (!activeSerial) {
      setPackages([]);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listApps(activeSerial, includeSystem);
      setPackages(list);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to load packages",
        message: formatError(err),
      });
    } finally {
      setLoading(false);
    }
  }, [activeSerial, includeSystem, addToast]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return packages;
    return packages.filter((p) => p.packageName.toLowerCase().includes(q));
  }, [packages, query]);

  const handleInstallPath = async (apkPath: string) => {
    if (!activeSerial) {
      addToast({
        kind: "warning",
        title: "No active device selected",
      });
      return;
    }
    setInstalling(true);
    const prevSet = new Set(packages.map((p) => p.packageName));
    try {
      const res = await api.installApk(activeSerial, apkPath);
      if (res.success) {
        const updatedList = await api.listApps(activeSerial, includeSystem);
        setPackages(updatedList);
        const newlyAdded = updatedList.find((p) => !prevSet.has(p.packageName));
        if (newlyAdded) {
          setLastInstalledPkg(newlyAdded.packageName);
          addToast({
            kind: "success",
            title: "APK installed — ready to launch",
            message: `${newlyAdded.packageName} installed. Use Quick Launch below or click Launch in the list.`,
          });
        } else {
          setLastInstalledPkg(null);
          addToast({
            kind: "success",
            title: "APK installed",
            message: res.message || `${apkPath} — click Launch in the list to open it.`,
          });
        }
      } else {
        addToast({
          kind: "error",
          title: "APK install failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "APK install failed",
        message: formatError(err),
      });
    } finally {
      setInstalling(false);
    }
  };

  const handleBrowseApk = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          {
            name: "Android Package",
            extensions: ["apk", "apks"],
          },
        ],
      });
      if (typeof selected === "string") {
        await handleInstallPath(selected);
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Could not open file picker",
        message: formatError(err),
      });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] as (File & { path?: string }) | undefined;
    if (!file) return;
    if (file.path) {
      void handleInstallPath(file.path);
    } else {
      addToast({
        kind: "info",
        title: "Use Browse for APK path",
        message: "Browser drop did not expose the absolute file path.",
      });
    }
  };

  const runPkgAction = async (
    pkg: string,
    label: string,
    fn: () => Promise<{ success: boolean; message: string; stderr: string }>,
    refresh = false,
  ) => {
    setBusyPkg(pkg);
    try {
      const res = await fn();
      if (res.success) {
        addToast({
          kind: "success",
          title: `${label}: ${pkg}`,
          message: res.message || undefined,
        });
        if (refresh) await loadApps();
      } else {
        addToast({
          kind: "error",
          title: `${label} failed`,
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: `${label} failed`,
        message: formatError(err),
      });
    } finally {
      setBusyPkg(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Apps &amp; APK Installer
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? `${packages.length} packages loaded from ${activeSerial}`
              : "Select an active device to manage applications."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadApps()}
          disabled={!activeSerial || loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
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
          onClick={() => void handleBrowseApk()}
          disabled={!activeSerial || installing}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50 sm:mt-0"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Browse APK
        </button>
      </div>

      {lastInstalledPkg && activeSerial && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
          <span className="text-emerald-800 dark:text-emerald-300">
            Newly installed:{" "}
            <span className="font-mono font-semibold">{lastInstalledPkg}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyPkg === lastInstalledPkg}
              onClick={() =>
                void runPkgAction(lastInstalledPkg, "Launch", () =>
                  api.launchAppPackage(activeSerial, lastInstalledPkg),
                )
              }
              className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              Launch App
            </button>
            <button
              type="button"
              onClick={() => setLastInstalledPkg(null)}
              className="text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search package name…"
            className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={includeSystem}
            onChange={(e) => setIncludeSystem(e.target.checked)}
            className="rounded accent-emerald-500"
          />
          Show system apps
        </label>
      </div>

      {/* Package list */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
        {loading && packages.length === 0 ? (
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
                      onClick={() => openMonitorForApp(pkg.packageName)}
                      title="Monitor app CPU & RAM"
                      className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-500/20 disabled:opacity-40 dark:text-violet-400"
                    >
                      <Activity className="h-3 w-3" />
                      Monitor
                    </button>
                    <button
                      type="button"
                      disabled={busy || !activeSerial}
                      onClick={() => openLogsForApp(pkg.packageName)}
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
                        void runPkgAction(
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
                        void runPkgAction(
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
                        void runPkgAction(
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
                        void runPkgAction(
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
    </div>
  );
}
