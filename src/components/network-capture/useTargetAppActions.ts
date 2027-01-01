import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/tauri";
import type { AppPackage } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";

export function useTargetAppActions(activeSerial: string | null, targetPackage: string | null) {
  const addToast = useUiStore((s) => s.addToast);

  const [apps, setApps] = useState<AppPackage[]>([]);
  const [includeSystem, setIncludeSystem] = useState(true);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appActionBusy, setAppActionBusy] = useState(false);

  const loadApps = useCallback(async () => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    setLoadingApps(true);
    try {
      const list = await api.listApps(activeSerial, includeSystem);
      setApps(list);
    } catch {
      // silent if offline
    } finally {
      setLoadingApps(false);
    }
  }, [activeSerial, includeSystem]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  const handleLaunchTargetApp = async () => {
    if (!activeSerial || !targetPackage) return;
    setAppActionBusy(true);
    try {
      const res = await api.launchAppPackage(activeSerial, targetPackage);
      if (res.success) {
        addToast({
          kind: "success",
          title: "App launched",
          message: `Opened ${targetPackage}.`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to launch app",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to launch app",
        message: formatError(err),
      });
    } finally {
      setAppActionBusy(false);
    }
  };

  const handleForceStopTargetApp = async () => {
    if (!activeSerial || !targetPackage) return;
    setAppActionBusy(true);
    try {
      const res = await api.forceStopApp(activeSerial, targetPackage);
      if (res.success) {
        addToast({
          kind: "info",
          title: "App stopped",
          message: `Force-stopped ${targetPackage}.`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to stop app",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to stop app",
        message: formatError(err),
      });
    } finally {
      setAppActionBusy(false);
    }
  };

  return {
    apps,
    includeSystem,
    setIncludeSystem,
    loadingApps,
    appActionBusy,
    loadApps,
    handleLaunchTargetApp,
    handleForceStopTargetApp,
  };
}
