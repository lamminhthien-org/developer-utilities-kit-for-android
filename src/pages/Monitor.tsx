import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Square,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { AppProfilerPanel } from "../components/monitor/AppProfilerPanel";
import { MAX_SAMPLES } from "../components/monitor/Sparkline";
import { SystemMetricsGrid } from "../components/monitor/SystemMetricsGrid";
import { TopProcessesTable } from "../components/monitor/TopProcessesTable";
import { api } from "../lib/tauri";
import type { AppPackage, DeviceMetrics } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

export function MonitorPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const devices = useDevicesStore((s) => s.devices);
  const targetPackage = useUiStore((s) => s.targetPackage);
  const setTargetPackage = useUiStore((s) => s.setTargetPackage);
  const openLogsForApp = useUiStore((s) => s.openLogsForApp);
  const addToast = useUiStore((s) => s.addToast);

  const activeDevice = devices.find((d) => d.serial === activeSerial) ?? null;

  const [apps, setApps] = useState<AppPackage[]>([]);
  const [includeSystem, setIncludeSystem] = useState(true);
  const [loadingApps, setLoadingApps] = useState(false);

  const [metrics, setMetrics] = useState<DeviceMetrics | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [ramHistory, setRamHistory] = useState<number[]>([]);
  const [appRamHistory, setAppRamHistory] = useState<number[]>([]);
  const [appCpuHistory, setAppCpuHistory] = useState<number[]>([]);

  const [polling, setPolling] = useState(true);
  const [intervalMs, setIntervalMs] = useState(2000);
  const [busy, setBusy] = useState(false);
  const [procSearch, setProcSearch] = useState("");
  const lastSerialRef = useRef<string | null>(null);
  const lastPkgRef = useRef<string | null>(null);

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

  const fetchMetrics = useCallback(async () => {
    if (!activeSerial) return;
    setBusy(true);
    try {
      const data = await api.getDeviceMetrics(activeSerial, targetPackage);
      setMetrics(data);
      setCpuHistory((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), data.cpuPercent]);
      setRamHistory((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), data.ramPercent]);
      if (data.appMetric) {
        setAppRamHistory((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), data.appMetric!.pssMb]);
        setAppCpuHistory((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), data.appMetric!.cpuPercent]);
      }
    } catch (err) {
      if (polling) {
        setPolling(false);
      }
      addToast({
        kind: "error",
        title: "Failed to read device metrics",
        message: formatError(err),
      });
    } finally {
      setBusy(false);
    }
  }, [activeSerial, targetPackage, polling, addToast]);

  // Reset history when switching device or package
  useEffect(() => {
    if (lastSerialRef.current !== activeSerial) {
      lastSerialRef.current = activeSerial;
      setCpuHistory([]);
      setRamHistory([]);
      setAppRamHistory([]);
      setAppCpuHistory([]);
      setMetrics(null);
    } else if (lastPkgRef.current !== targetPackage) {
      lastPkgRef.current = targetPackage;
      setAppRamHistory([]);
      setAppCpuHistory([]);
    }
  }, [activeSerial, targetPackage]);

  useEffect(() => {
    if (!activeSerial) return;
    void fetchMetrics();
    if (!polling) return;
    const id = window.setInterval(() => {
      void fetchMetrics();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [activeSerial, polling, intervalMs, fetchMetrics]);

  const filteredProcs = useMemo(() => {
    const list = metrics?.topProcesses ?? [];
    const q = procSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        String(p.pid).includes(q) ||
        p.user.toLowerCase().includes(q),
    );
  }, [metrics, procSearch]);

  const handleLaunchApp = async () => {
    if (!activeSerial || !targetPackage) return;
    try {
      const res = await api.launchAppPackage(activeSerial, targetPackage);
      addToast({
        kind: res.success ? "success" : "warning",
        title: res.success ? `Launched ${targetPackage}` : "Launch notice",
        message: res.message || res.stderr || undefined,
      });
      void fetchMetrics();
    } catch (err) {
      addToast({ kind: "error", title: "Failed to launch app", message: formatError(err) });
    }
  };

  const handleForceStopApp = async () => {
    if (!activeSerial || !targetPackage) return;
    try {
      const res = await api.forceStopApp(activeSerial, targetPackage);
      addToast({
        kind: res.success ? "info" : "error",
        title: res.success ? `Force-stopped ${targetPackage}` : "Force-stop failed",
        message: res.message || res.stderr || undefined,
      });
      void fetchMetrics();
    } catch (err) {
      addToast({ kind: "error", title: "Failed to stop app", message: formatError(err) });
    }
  };

  const appMaxRam = Math.max(128, ...appRamHistory) * 1.25;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            <Activity className="h-5 w-5 text-emerald-500" />
            Resource Monitor
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Live CPU, RAM, and per-app memory profiling for{" "}
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-200">
              {activeDevice ? `${activeDevice.model ?? activeDevice.serial}` : "no active device"}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={intervalMs}
            onChange={(e) => setIntervalMs(Number(e.target.value))}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value={1000}>1s</option>
            <option value={2000}>2s</option>
            <option value={5000}>5s</option>
          </select>

          <button
            type="button"
            onClick={() => setPolling((p) => !p)}
            disabled={!activeSerial}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              polling
                ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-400"
                : "bg-emerald-500 text-white hover:bg-emerald-600"
            }`}
          >
            {polling ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {polling ? "Pause" : "Resume"}
          </button>

          <button
            type="button"
            onClick={() => void fetchMetrics()}
            disabled={!activeSerial || busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* App Selector Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex min-w-[260px] flex-1 items-center gap-2">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Target App
          </span>
          <AppSelector
            apps={apps}
            value={targetPackage}
            onChange={setTargetPackage}
            disabled={!activeSerial || loadingApps}
            allLabel="— All Device Processes —"
            className="w-full"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={includeSystem}
            onChange={(e) => setIncludeSystem(e.target.checked)}
            className="rounded border-zinc-300 text-emerald-500 focus:ring-emerald-500"
          />
          System apps
        </label>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openLogsForApp(targetPackage)}
            disabled={!activeSerial}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <ScrollText className="h-3.5 w-3.5" />
            App Logs
          </button>

          {targetPackage && (
            <>
              <button
                type="button"
                onClick={() => void handleLaunchApp()}
                disabled={!activeSerial}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400"
              >
                <Play className="h-3.5 w-3.5" />
                Launch
              </button>
              <button
                type="button"
                onClick={() => void handleForceStopApp()}
                disabled={!activeSerial}
                className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-500/25 dark:text-red-400"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            </>
          )}
        </div>
      </div>

      <SystemMetricsGrid
        metrics={metrics}
        cpuHistory={cpuHistory}
        ramHistory={ramHistory}
      />

      {targetPackage && (
        <AppProfilerPanel
          targetPackage={targetPackage}
          metrics={metrics}
          appRamHistory={appRamHistory}
          appCpuHistory={appCpuHistory}
          appMaxRam={appMaxRam}
        />
      )}

      <TopProcessesTable
        activeSerial={activeSerial}
        targetPackage={targetPackage}
        procSearch={procSearch}
        onProcSearchChange={setProcSearch}
        filteredProcs={filteredProcs}
        onSelectPackage={setTargetPackage}
      />
    </div>
  );
}
