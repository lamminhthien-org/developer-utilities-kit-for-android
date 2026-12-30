import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Loader2, Upload } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { ToastContainer } from "./components/Toast";
import { api } from "./lib/tauri";
import { AppsPage } from "./pages/Apps";
import { ControlPage } from "./pages/Control";
import { DevicesPage } from "./pages/Devices";
import { EventLogPage } from "./pages/EventLog";
import { FileExplorerPage } from "./pages/FileExplorer";
import { IntentTesterPage } from "./pages/IntentTester";
import { MacrosPage } from "./pages/Macros";
import { MonitorPage } from "./pages/Monitor";
import { NetworkCapturePage } from "./pages/NetworkCapture";
import { NetworkGpsPage } from "./pages/NetworkGps";
import { PerfProfilerPage } from "./pages/PerfProfiler";
import { PermissionsPage } from "./pages/Permissions";
import { PowerDevPage } from "./pages/PowerDev";
import { RnDebugPage } from "./pages/RnDebug";
import { ScreenSimPage } from "./pages/ScreenSim";
import { SetupPage } from "./pages/Setup";
import { ShellLogsPage } from "./pages/ShellLogs";
import { UiInspectorPage } from "./pages/UiInspector";
import { useDevicesStore } from "./store/devices";
import { formatError, useUiStore } from "./store/ui";

function isApkPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith(".apk") || lower.endsWith(".apks");
}

function basename(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

export function App() {
  const page = useUiStore((s) => s.page);
  const setPage = useUiStore((s) => s.setPage);
  const addToast = useUiStore((s) => s.addToast);
  const setDevices = useDevicesStore((s) => s.setDevices);
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const refreshDevices = useDevicesStore((s) => s.refreshDevices);
  const checkEnv = useDevicesStore((s) => s.checkEnv);
  const refreshScrcpySessions = useDevicesStore((s) => s.refreshScrcpySessions);

  const [dragApkPaths, setDragApkPaths] = useState<string[] | null>(null);
  const [globalInstalling, setGlobalInstalling] = useState(false);

  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) {
        return;
      }
      event.preventDefault();
    };

    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unlistenDevices: (() => void) | undefined;

    const bootstrap = async () => {
      const env = await checkEnv(true);
      if (!cancelled && env && !env.ready) {
        setPage("setup");
      }

      try {
        const unlisten = await api.onDevicesChanged((devices) => {
          if (!cancelled) {
            setDevices(devices);
          }
        });
        if (cancelled) {
          unlisten();
        } else {
          unlistenDevices = unlisten;
        }
      } catch {
        // ignore if event bridge unavailable
      }

      await api.startDeviceTracker().catch(() => {});
      if (!cancelled) {
        await Promise.all([refreshDevices(true), refreshScrcpySessions()]);
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unlistenDevices?.();
    };
  }, [checkEnv, setPage, setDevices, refreshDevices, refreshScrcpySessions]);

  useEffect(() => {
    let cancelled = false;
    let unlistenDragDrop: (() => void) | undefined;

    const installDroppedApks = async (paths: string[]) => {
      const serial = useDevicesStore.getState().activeSerial;
      if (!serial) {
        addToast({
          kind: "warning",
          title: "No active device",
          message: "Select a connected device before dropping an APK.",
        });
        return;
      }

      setGlobalInstalling(true);
      try {
        for (const apkPath of paths) {
          const fileName = basename(apkPath);
          try {
            const res = await api.installApk(serial, apkPath);
            console.info(`[APK Drop] ${fileName} on ${serial}:`, res);
            if (res.success) {
              addToast({
                kind: "success",
                title: `Installed ${fileName}`,
                message: res.message || `Installed on ${serial}`,
              });
            } else {
              addToast({
                kind: "error",
                title: `Failed to install ${fileName}`,
                message: res.message || res.stderr || `Install failed on ${serial}`,
              });
            }
          } catch (err) {
            console.error(`[APK Drop] ${fileName} on ${serial} error:`, err);
            addToast({
              kind: "error",
              title: `Failed to install ${fileName}`,
              message: formatError(err),
            });
          }
        }
      } finally {
        if (!cancelled) {
          setGlobalInstalling(false);
        }
      }
    };

    const subscribeDragDrop = async () => {
      try {
        const appWindow = getCurrentWindow();
        const unlisten = await appWindow.onDragDropEvent((event) => {
          if (cancelled) return;
          const payload = event.payload;
          if (payload.type === "enter") {
            const apks = payload.paths.filter(isApkPath);
            if (apks.length > 0) {
              setDragApkPaths(apks);
            }
          } else if (payload.type === "over") {
            // Keep overlay visible if already dragging APKs
          } else if (payload.type === "leave") {
            setDragApkPaths(null);
          } else if (payload.type === "drop") {
            const apks = payload.paths.filter(isApkPath);
            setDragApkPaths(null);
            if (apks.length > 0) {
              void installDroppedApks(apks);
            }
          }
        });
        if (cancelled) {
          unlisten();
        } else {
          unlistenDragDrop = unlisten;
        }
      } catch {
        // Safely ignore when running outside a Tauri WebView
      }
    };

    void subscribeDragDrop();

    return () => {
      cancelled = true;
      unlistenDragDrop?.();
    };
  }, [addToast]);

  const renderPage = () => {
    switch (page) {
      case "setup":
        return <SetupPage />;
      case "devices":
        return <DevicesPage />;
      case "control":
        return <ControlPage />;
      case "screen-sim":
        return <ScreenSimPage />;
      case "apps":
        return <AppsPage />;
      case "permissions":
        return <PermissionsPage />;
      case "ui-inspector":
        return <UiInspectorPage />;
      case "intent-tester":
        return <IntentTesterPage />;
      case "files":
        return <FileExplorerPage />;
      case "monitor":
        return <MonitorPage />;
      case "perf-profiler":
        return <PerfProfilerPage />;
      case "power-dev":
        return <PowerDevPage />;
      case "shell-logs":
        return <ShellLogsPage />;
      case "event-log":
        return <EventLogPage />;
      case "network-gps":
        return <NetworkGpsPage />;
      case "network-capture":
        return <NetworkCapturePage />;
      case "rn-debug":
        return <RnDebugPage />;
      case "macros":
        return <MacrosPage />;
    }
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Sidebar />
      <main className="h-full min-w-0 flex-1 overflow-y-auto overflow-x-auto bg-zinc-50/70 dark:bg-zinc-950/90">
        {renderPage()}
      </main>

      {(dragApkPaths || globalInstalling) && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm">
          <div className="mx-4 flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-500/15 px-8 py-10 text-center shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40">
              {globalInstalling ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <Upload className="h-7 w-7" />
              )}
            </div>
            <h3 className="mt-4 text-base font-semibold text-white">
              {globalInstalling
                ? "Installing APK…"
                : `Drop APK to install on ${activeSerial ?? "active device"}`}
            </h3>
            <p className="mt-1.5 text-xs text-emerald-100/80">
              {globalInstalling
                ? "Please wait while adb installs the package."
                : dragApkPaths && dragApkPaths.length > 0
                  ? dragApkPaths.map(basename).join(", ")
                  : "Release to install"}
            </p>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}

export default App;
