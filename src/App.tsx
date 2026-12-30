import { useEffect } from "react";
import { Sidebar } from "./components/Sidebar";
import { ToastContainer } from "./components/Toast";
import { api } from "./lib/tauri";
import { AppsPage } from "./pages/Apps";
import { ControlPage } from "./pages/Control";
import { DevicesPage } from "./pages/Devices";
import { MacrosPage } from "./pages/Macros";
import { NetworkGpsPage } from "./pages/NetworkGps";
import { SetupPage } from "./pages/Setup";
import { useDevicesStore } from "./store/devices";
import { useUiStore } from "./store/ui";

export function App() {
  const page = useUiStore((s) => s.page);
  const setPage = useUiStore((s) => s.setPage);
  const setDevices = useDevicesStore((s) => s.setDevices);
  const refreshDevices = useDevicesStore((s) => s.refreshDevices);
  const checkEnv = useDevicesStore((s) => s.checkEnv);
  const refreshScrcpySessions = useDevicesStore((s) => s.refreshScrcpySessions);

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

  const renderPage = () => {
    switch (page) {
      case "setup":
        return <SetupPage />;
      case "devices":
        return <DevicesPage />;
      case "control":
        return <ControlPage />;
      case "apps":
        return <AppsPage />;
      case "network-gps":
        return <NetworkGpsPage />;
      case "macros":
        return <MacrosPage />;
    }
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Sidebar />
      <main className="h-full flex-1 overflow-y-auto bg-zinc-50/70 dark:bg-zinc-950/90">
        {renderPage()}
      </main>
      <ToastContainer />
    </div>
  );
}

export default App;
