import { useCallback, useEffect, useState } from "react";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  Loader2,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Sliders,
  StepForward,
  Sun,
  SunMoon,
  Thermometer,
  Zap,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type {
  AppPackage,
  BatteryStatus,
  DevOptionsState,
  DozeStatus,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

const BATTERY_PRESETS = [5, 15, 50, 100];
const ANIM_PRESETS = [
  { label: "0x Off", value: 0 },
  { label: "0.5x", value: 0.5 },
  { label: "1x", value: 1 },
  { label: "2x", value: 2 },
  { label: "5x", value: 5 },
];
const STANDBY_BUCKETS = [
  { value: "active", label: "Active" },
  { value: "working_set", label: "Working Set" },
  { value: "frequent", label: "Frequent" },
  { value: "rare", label: "Rare" },
  { value: "restricted", label: "Restricted" },
] as const;

const BUCKET_BADGE: Record<string, string> = {
  exempted:
    "bg-sky-500/15 text-sky-700 ring-sky-500/30 dark:text-sky-300",
  active:
    "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  working_set:
    "bg-teal-500/15 text-teal-700 ring-teal-500/30 dark:text-teal-300",
  frequent:
    "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
  rare: "bg-orange-500/15 text-orange-700 ring-orange-500/30 dark:text-orange-300",
  restricted:
    "bg-red-500/15 text-red-700 ring-red-500/30 dark:text-red-300",
  never:
    "bg-zinc-200 text-zinc-700 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700",
};

function dozeBadgeClass(state: string): string {
  const upper = state.toUpperCase();
  if (upper.includes("IDLE") && !upper.includes("MAINTENANCE")) {
    return "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300";
  }
  if (upper === "ACTIVE") {
    return "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300";
  }
  if (upper === "UNKNOWN") {
    return "bg-zinc-200 text-zinc-600 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700";
  }
  return "bg-sky-500/15 text-sky-700 ring-sky-500/30 dark:text-sky-300";
}

function powerSourceLabel(battery: BatteryStatus | null): string {
  if (!battery) return "—";
  const sources: string[] = [];
  if (battery.acPowered) sources.push("AC");
  if (battery.usbPowered) sources.push("USB");
  if (battery.wirelessPowered) sources.push("Wireless");
  return sources.length > 0 ? sources.join(" + ") : "Unplugged";
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="min-w-0">
        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
          {label}
        </p>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[18px]" : "translate-x-[3px]"
          }`}
        />
      </button>
    </div>
  );
}

export function PowerDevPage() {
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

  const refreshBattery = useCallback(
    async (serial: string) => {
      const status = await api.getBatteryStatus(serial);
      setBattery(status);
      if (status.level !== null) setSimLevel(status.level);
      setSimCharging(
        status.acPowered || status.usbPowered || status.wirelessPowered,
      );
      if (status.temperatureC !== null) {
        setSimTempC(status.temperatureC.toFixed(1));
      }
    },
    [],
  );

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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
      await refreshDevOpts(activeSerial);
      addToast({
        kind: "success",
        title: `Animation scale set to ${scale}x`,
      });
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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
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
      if (!res.success) {
        throw new Error(res.message);
      }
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

  const disabled = !activeSerial || loading;
  const batteryLevel = battery?.level ?? null;
  const BatteryIcon =
    battery?.status === "Charging"
      ? BatteryCharging
      : batteryLevel !== null && batteryLevel <= 20
        ? BatteryLow
        : BatteryFull;

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Zap className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Power, Doze &amp; Dev Options
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Simulate battery state, control Doze &amp; App Standby buckets, and toggle quick Developer Options.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={!activeSerial || loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {!activeSerial ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/50 p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
          <Zap className="mb-2 h-7 w-7 text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No device selected
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Connect or select an Android device to simulate battery, Doze mode, and Developer Options.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Card 1: Battery Simulator */}
          <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BatteryIcon className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Battery Simulator
                </h2>
              </div>
              {battery?.status && (
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {battery.status}
                  {battery.health ? ` · ${battery.health}` : ""}
                </span>
              )}
            </div>

            {/* Live metrics */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Level
                </p>
                <p className="mt-0.5 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {batteryLevel !== null ? `${batteryLevel}%` : "—"}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Thermometer className="h-3 w-3" />
                  Temp
                </p>
                <p className="mt-0.5 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {battery?.temperatureC !== null &&
                  battery?.temperatureC !== undefined
                    ? `${battery.temperatureC.toFixed(1)}°C`
                    : "—"}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Power Source
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {powerSourceLabel(battery)}
                </p>
              </div>
            </div>

            {/* Level slider + presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Simulated Level
                </span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {simLevel}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={simLevel}
                disabled={disabled}
                onChange={(e) => setSimLevel(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {BATTERY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSimLevel(preset)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                      simLevel === preset
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>

            {/* Charging & temperature */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Charging State
                </span>
                <div className="grid grid-cols-2 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setSimCharging(true)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      simCharging
                        ? "bg-emerald-500 text-white"
                        : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                  >
                    Charging
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setSimCharging(false)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      !simCharging
                        ? "bg-zinc-700 text-white dark:bg-zinc-700"
                        : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                  >
                    Unplugged
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="battery-temp-input"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Temperature (°C)
                </label>
                <input
                  id="battery-temp-input"
                  type="number"
                  step="0.5"
                  min="-20"
                  max="80"
                  value={simTempC}
                  disabled={disabled}
                  onChange={(e) => setSimTempC(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={disabled || busyKey !== null}
                onClick={() => void handleApplyBattery()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
              >
                {busyKey === "battery-apply" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Apply Simulation
              </button>
              <button
                type="button"
                disabled={disabled || busyKey !== null}
                onClick={() => void handleResetBattery()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {busyKey === "battery-reset" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Reset
              </button>
            </div>
          </section>

          {/* Card 2: Doze Mode & App Standby */}
          <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Doze Mode &amp; App Standby
              </h2>
            </div>

            {/* Live Doze states */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Deep Doze
                </p>
                <span
                  className={`mt-1 inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ring-1 ${dozeBadgeClass(
                    doze?.deepState ?? "UNKNOWN",
                  )}`}
                >
                  {doze?.deepState ?? "UNKNOWN"}
                </span>
              </div>
              <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Light Doze
                </p>
                <span
                  className={`mt-1 inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ring-1 ${dozeBadgeClass(
                    doze?.lightState ?? "UNKNOWN",
                  )}`}
                >
                  {doze?.lightState ?? "UNKNOWN"}
                </span>
              </div>
            </div>

            {/* Doze action buttons */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={disabled || busyKey !== null}
                onClick={() => void handleDozeAction("force_idle", "Force Idle")}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busyKey === "doze-force_idle" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
                Force Idle
              </button>
              <button
                type="button"
                disabled={disabled || busyKey !== null}
                onClick={() => void handleDozeAction("step", "Step")}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {busyKey === "doze-step" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <StepForward className="h-3.5 w-3.5" />
                )}
                Step
              </button>
              <button
                type="button"
                disabled={disabled || busyKey !== null}
                onClick={() => void handleDozeAction("unforce", "Unforce")}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {busyKey === "doze-unforce" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Unforce
              </button>
            </div>

            {/* App Standby sub-panel */}
            <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  App Standby &amp; Whitelist
                </span>
                {selectedPkg && standbyBucket && (
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ring-1 ${
                      BUCKET_BADGE[standbyBucket] ?? BUCKET_BADGE.never
                    }`}
                  >
                    {standbyBucket}
                  </span>
                )}
              </div>

              <AppSelector
                apps={apps}
                value={selectedPkg}
                onChange={setSelectedPkg}
                disabled={disabled}
                allLabel="Select an app…"
                placeholder="Search package name…"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || !selectedPkg || busyKey !== null}
                  onClick={() => void handleWhitelist(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-300"
                >
                  {busyKey === "whitelist-add" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Whitelist
                </button>
                <button
                  type="button"
                  disabled={disabled || !selectedPkg || busyKey !== null}
                  onClick={() => void handleWhitelist(false)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {busyKey === "whitelist-remove" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldOff className="h-3.5 w-3.5" />
                  )}
                  Remove
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={targetBucket}
                  disabled={disabled || !selectedPkg || busyKey !== null}
                  onChange={(e) => setTargetBucket(e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  {STANDBY_BUCKETS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label} ({b.value})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={disabled || !selectedPkg || busyKey !== null}
                  onClick={() => void handleSetBucket(targetBucket)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                >
                  {busyKey === "standby-bucket" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Set Bucket
                </button>
              </div>
            </div>
          </section>

          {/* Card 3: Quick Developer Options */}
          <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 xl:col-span-2 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Quick Developer Options
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Left column: Animation scales, Dark mode, Font scale */}
              <div className="space-y-4">
                {/* Animation scales */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Animation Scales
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {devOpts?.windowAnimationScale !== null &&
                      devOpts?.windowAnimationScale !== undefined
                        ? `win ${devOpts.windowAnimationScale}x · trans ${
                            devOpts.transitionAnimationScale ?? "—"
                          }x · anim ${devOpts.animatorDurationScale ?? "—"}x`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ANIM_PRESETS.map((preset) => {
                      const active =
                        devOpts?.windowAnimationScale === preset.value &&
                        devOpts?.transitionAnimationScale === preset.value &&
                        devOpts?.animatorDurationScale === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          disabled={disabled || busyKey !== null}
                          onClick={() => void handleAnimationScale(preset.value)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                            active
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dark mode */}
                <div className="space-y-2">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Dark Mode
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-950">
                    {(
                      [
                        { mode: "no", label: "Light", Icon: Sun },
                        { mode: "yes", label: "Dark", Icon: Moon },
                        { mode: "auto", label: "Auto", Icon: SunMoon },
                      ] as const
                    ).map(({ mode, label, Icon }) => {
                      const active = devOpts?.darkMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={disabled || busyKey !== null}
                          onClick={() => void handleDarkMode(mode)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                            active
                              ? "bg-emerald-500 text-white shadow-sm"
                              : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font scale */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Font Scale
                    </span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {fontScaleDraft.toFixed(2)}x
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] text-zinc-400">
                      0.85x
                    </span>
                    <input
                      type="range"
                      min={0.85}
                      max={1.5}
                      step={0.05}
                      value={fontScaleDraft}
                      disabled={disabled}
                      onChange={(e) => setFontScaleDraft(Number(e.target.value))}
                      className="flex-1 accent-emerald-500"
                    />
                    <span className="font-mono text-[11px] text-zinc-400">
                      1.5x
                    </span>
                    <button
                      type="button"
                      disabled={disabled || busyKey !== null}
                      onClick={() => void handleApplyFontScale()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {busyKey === "font-scale" && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Apply
                    </button>
                  </div>
                </div>
              </div>

              {/* Right column: Toggle switches */}
              <div className="flex flex-col justify-center gap-2.5">
                <ToggleRow
                  label="Show Touches"
                  description="Display visual feedback for screen taps."
                  checked={devOpts?.showTouches ?? false}
                  disabled={disabled || busyKey !== null}
                  onToggle={(next) =>
                    void handleDevToggle("show_touches", "Show Touches", next)
                  }
                />
                <ToggleRow
                  label="Pointer Location"
                  description="Show current touch coordinates overlay."
                  checked={devOpts?.pointerLocation ?? false}
                  disabled={disabled || busyKey !== null}
                  onToggle={(next) =>
                    void handleDevToggle(
                      "pointer_location",
                      "Pointer Location",
                      next,
                    )
                  }
                />
                <ToggleRow
                  label="Stay Awake (plugged)"
                  description="Keep the screen on while charging."
                  checked={devOpts?.stayAwake ?? false}
                  disabled={disabled || busyKey !== null}
                  onToggle={(next) =>
                    void handleDevToggle(
                      "stay_awake",
                      "Stay Awake (plugged)",
                      next,
                    )
                  }
                />
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
