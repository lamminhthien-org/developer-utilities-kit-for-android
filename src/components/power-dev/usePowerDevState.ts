import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/tauri";
import type {
  AppPackage,
  BatteryStatus,
  DevOptionsState,
  DozeStatus,
} from "../../lib/types";
import { useDevicesStore } from "../../store/devices";
import { formatError, useUiStore } from "../../store/ui";
import { STANDBY_BUCKETS } from "./constants";

export function usePowerDevState() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Battery state
  const [battery, setBattery] = useState<BatteryStatus | null>(null);
  const [simLevel, setSimLevel] = useState(50);
  const [simCharging, setSimCharging] = useState(false);
  const [simTempC, setSimTempC] = useState("25.0");

  // Doze & standby state
  const [doze, setDoze] = useState<DozeStatus | null>(null);
  const [apps, setApps] = useState<AppPackage[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<string | null>(null);
  const [standbyBucket, setStandbyBucket] = useState<string | null>(null);
  const [targetBucket, setTargetBucket] = useState<string>("active");

  // Dev options state
  const [devOpts, setDevOpts] = useState<DevOptionsState | null>(null);
  const [fontScaleDraft, setFontScaleDraft] = useState(1.0);

  const refreshBattery = useCallback(async (serial: string) => {
    const status = await api.getBatteryStatus(serial);
    setBattery(status);
    if (status.level !== null) setSimLevel(status.level);
    setSimCharging(
      status.acPowered || status.usbPowered || status.wirelessPowered,
    );
    if (status.temperatureC !== null) {
      setSimTempC(status.temperatureC.toFixed(1));
    }
  }, []);

  const refreshDoze = useCallback(async (serial: string) => {
    const status = await api.getDozeStatus(serial);
    setDoze(status);
  }, []);

  const refreshDevOpts = useCallback(async (serial: string) => {
    const state = await api.getDevOptions(serial);
    setDevOpts(state);
    if (state.fontScale !== null) {
      setFontScaleDraft(Math.min(1.5, Math.max(0.85, state.fontScale)));
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!activeSerial) return;
    setLoading(true);
    try {
      await Promise.all([
        refreshBattery(activeSerial),
        refreshDoze(activeSerial),
        refreshDevOpts(activeSerial),
        api
          .listApps(activeSerial, false)
          .then((list) => setApps(list))
          .catch(() => setApps([])),
      ]);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to load power & dev state",
        message: formatError(err),
      });
    } finally {
      setLoading(false);
    }
  }, [activeSerial, refreshBattery, refreshDoze, refreshDevOpts, addToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeSerial || !selectedPkg) {
      setStandbyBucket(null);
      return;
    }
    let cancelled = false;
    api
      .getStandbyBucket(activeSerial, selectedPkg)
      .then((bucket) => {
        if (cancelled) return;
        setStandbyBucket(bucket);
        if (STANDBY_BUCKETS.some((b) => b.value === bucket)) {
          setTargetBucket(bucket);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setStandbyBucket(null);
        addToast({
          kind: "error",
          title: "Failed to read standby bucket",
          message: formatError(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [activeSerial, selectedPkg, addToast]);

  const handleApplyBattery = async () => {
    if (!activeSerial) return;
    const parsedTemp = Number.parseFloat(simTempC);
    const tempTenths = Number.isFinite(parsedTemp)
      ? Math.round(parsedTemp * 10)
      : null;

    setBusyKey("battery-apply");
    try {
      const res = await api.setBatterySimulation(
        activeSerial,
        simLevel,
        simCharging,
        tempTenths,
      );
      if (!res.success) throw new Error(res.message);
      await refreshBattery(activeSerial);
      addToast({
        kind: "success",
        title: "Battery simulation applied",
        message: `${simLevel}% · ${simCharging ? "Charging" : "Unplugged"}${
          tempTenths !== null ? ` · ${(tempTenths / 10).toFixed(1)}°C` : ""
        }`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Battery simulation failed",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetBattery = async () => {
    if (!activeSerial) return;
    setBusyKey("battery-reset");
    try {
      const res = await api.resetBatterySimulation(activeSerial);
      if (!res.success) throw new Error(res.message);
      await refreshBattery(activeSerial);
      addToast({ kind: "success", title: "Battery reset to real state" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to reset battery",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDozeAction = async (
    action: "force_idle" | "step" | "unforce",
    label: string,
  ) => {
    if (!activeSerial) return;
    setBusyKey(`doze-${action}`);
    try {
      const res = await api.setDozeAction(activeSerial, action);
      if (!res.success) throw new Error(res.message);
      await refreshDoze(activeSerial);
      addToast({ kind: "success", title: `Doze: ${label}` });
    } catch (err) {
      addToast({
        kind: "error",
        title: `Doze action failed (${label})`,
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleWhitelist = async (add: boolean) => {
    if (!activeSerial || !selectedPkg) return;
    setBusyKey(add ? "whitelist-add" : "whitelist-remove");
    try {
      const res = await api.setDozeWhitelist(activeSerial, selectedPkg, add);
      if (!res.success) throw new Error(res.message);
      addToast({
        kind: "success",
        title: add ? "Added to Doze whitelist" : "Removed from Doze whitelist",
        message: selectedPkg,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Whitelist update failed",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetBucket = async (bucket: string) => {
    if (!activeSerial || !selectedPkg) return;
    setBusyKey("standby-bucket");
    try {
      const res = await api.setStandbyBucket(activeSerial, selectedPkg, bucket);
      if (!res.success) throw new Error(res.message);
      const updated = await api.getStandbyBucket(activeSerial, selectedPkg);
      setStandbyBucket(updated);
      setTargetBucket(bucket);
      addToast({
        kind: "success",
        title: "Standby bucket updated",
        message: `${selectedPkg} → ${updated}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set standby bucket",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAnimationScale = async (scale: number) => {
    if (!activeSerial) return;
    setBusyKey(`anim-${scale}`);
    try {
      const res = await api.setAnimationScales(activeSerial, scale);
      if (!res.success) throw new Error(res.message);
      await refreshDevOpts(activeSerial);
      addToast({ kind: "success", title: `Animation scale set to ${scale}x` });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set animation scale",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDarkMode = async (mode: "no" | "yes" | "auto") => {
    if (!activeSerial) return;
    setBusyKey(`dark-${mode}`);
    try {
      const res = await api.setDarkMode(activeSerial, mode);
      if (!res.success) throw new Error(res.message);
      await refreshDevOpts(activeSerial);
      addToast({
        kind: "success",
        title: `Theme mode set to ${
          mode === "yes" ? "Dark" : mode === "no" ? "Light" : "Auto"
        }`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set dark mode",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleApplyFontScale = async () => {
    if (!activeSerial) return;
    setBusyKey("font-scale");
    try {
      const res = await api.setFontScale(activeSerial, fontScaleDraft);
      if (!res.success) throw new Error(res.message);
      await refreshDevOpts(activeSerial);
      addToast({
        kind: "success",
        title: `Font scale set to ${fontScaleDraft.toFixed(2)}x`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set font scale",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDevToggle = async (
    key: "show_touches" | "pointer_location" | "stay_awake",
    label: string,
    enabled: boolean,
  ) => {
    if (!activeSerial) return;
    setBusyKey(`toggle-${key}`);
    try {
      const res = await api.setDevToggle(activeSerial, key, enabled);
      if (!res.success) throw new Error(res.message);
      await refreshDevOpts(activeSerial);
      addToast({
        kind: "success",
        title: `${label} ${enabled ? "enabled" : "disabled"}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: `Failed to update ${label}`,
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  return {
    activeSerial,
    loading,
    busyKey,
    battery,
    simLevel,
    setSimLevel,
    simCharging,
    setSimCharging,
    simTempC,
    setSimTempC,
    doze,
    apps,
    selectedPkg,
    setSelectedPkg,
    standbyBucket,
    targetBucket,
    setTargetBucket,
    devOpts,
    fontScaleDraft,
    setFontScaleDraft,
    loadAll,
    handleApplyBattery,
    handleResetBattery,
    handleDozeAction,
    handleWhitelist,
    handleSetBucket,
    handleAnimationScale,
    handleDarkMode,
    handleApplyFontScale,
    handleDevToggle,
  };
}
