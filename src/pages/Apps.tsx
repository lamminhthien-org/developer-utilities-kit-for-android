import { useCallback, useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Play, RefreshCw, Search } from "lucide-react";
import { ApkDropZone } from "../components/apps/ApkDropZone";
import { PackageList } from "../components/apps/PackageList";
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

      <ApkDropZone
        activeSerial={activeSerial}
        installing={installing}
        dragActive={dragActive}
        onDragActiveChange={setDragActive}
        onDrop={handleDrop}
        onBrowse={() => void handleBrowseApk()}
      />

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

      <PackageList
        activeSerial={activeSerial}
        packagesCount={packages.length}
        filtered={filtered}
        loading={loading}
        busyPkg={busyPkg}
        onOpenMonitor={openMonitorForApp}
        onOpenLogs={openLogsForApp}
        onRunAction={runPkgAction}
      />
    </div>
  );
}
