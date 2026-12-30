import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Cpu,
  HardDrive,
  MemoryStick,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Search,
  Square,
  AlertTriangle,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { AppPackage, DeviceMetrics } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

const MAX_SAMPLES = 30;

function Sparkline({
  values,
  max = 100,
  color,
  fill,
}: {
  values: number[];
  max?: number;
  color: string;
  fill: string;
}) {
  const width = 260;
  const height = 56;
  const safeMax = Math.max(max, 1);

  if (values.length < 2) {
    return (
      <div className="flex h-14 w-full items-center justify-center rounded-lg border border-dashed border-zinc-200 text-[11px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
        Collecting samples…
      </div>
    );
  }

  const step = width / (MAX_SAMPLES - 1);
  const startOffset = (MAX_SAMPLES - values.length) * step;

  const points = values.map((v, i) => {
    const x = startOffset + i * step;
    const y = height - (Math.min(Math.max(v, 0), safeMax) / safeMax) * (height - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${points.join(" L ")}`;
  const areaPath = `${linePath} L ${(startOffset + (values.length - 1) * step).toFixed(1)},${height} L ${startOffset.toFixed(1)},${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-14 w-full overflow-visible">
      <path d={areaPath} fill={fill} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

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
          <select
            value={targetPackage ?? ""}
            onChange={(e) => setTargetPackage(e.target.value || null)}
            disabled={!activeSerial || loadingApps}
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="">— All Device Processes —</option>
            {apps.map((a) => (
              <option key={a.packageName} value={a.packageName}>
                {a.packageName}
                {a.isSystem ? " [sys]" : ""}
              </option>
            ))}
          </select>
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

      {/* System Telemetry Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* CPU Card */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <Cpu className="h-4 w-4 text-emerald-500" />
              CPU Usage
            </span>
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {metrics ? `${metrics.cpuCores} cores` : "—"}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {metrics ? `${metrics.cpuPercent.toFixed(1)}%` : "—"}
            </span>
            {metrics?.loadAvg && (
              <span className="font-mono text-[11px] text-zinc-500">
                load {metrics.loadAvg}
              </span>
            )}
          </div>
          <div className="mt-3">
            <Sparkline
              values={cpuHistory}
              max={100}
              color="#10b981"
              fill="rgba(16, 185, 129, 0.14)"
            />
          </div>
        </div>

        {/* RAM Card */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <MemoryStick className="h-4 w-4 text-sky-500" />
              RAM Usage
            </span>
            <span className="font-mono text-[10px] text-zinc-500">
              {metrics
                ? `${metrics.ramUsedMb.toFixed(0)} / ${metrics.ramTotalMb.toFixed(0)} MB`
                : "—"}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {metrics ? `${metrics.ramPercent.toFixed(1)}%` : "—"}
            </span>
            {metrics && (
              <span className="font-mono text-[11px] text-zinc-500">
                {metrics.ramAvailableMb.toFixed(0)} MB free
              </span>
            )}
          </div>
          <div className="mt-3">
            <Sparkline
              values={ramHistory}
              max={100}
              color="#0ea5e9"
              fill="rgba(14, 165, 233, 0.14)"
            />
          </div>
        </div>

        {/* Swap / Summary Card */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <HardDrive className="h-4 w-4 text-violet-500" />
              Swap Memory
            </span>
            <span className="font-mono text-[10px] text-zinc-500">
              {metrics ? `${metrics.swapTotalMb.toFixed(0)} MB total` : "—"}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {metrics ? `${metrics.swapUsedMb.toFixed(0)}` : "—"}
            </span>
            <span className="text-xs text-zinc-500">MB used</span>
          </div>
          <div className="mt-5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-violet-500 transition-all"
                style={{
                  width: `${
                    metrics && metrics.swapTotalMb > 0
                      ? Math.min(100, (metrics.swapUsedMb / metrics.swapTotalMb) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
            <div className="mt-2 flex justify-between font-mono text-[10px] text-zinc-500">
              <span>Processes: {metrics?.topProcesses.length ?? 0} shown</span>
              <span>
                {metrics && metrics.swapTotalMb > 0
                  ? `${((metrics.swapUsedMb / metrics.swapTotalMb) * 100).toFixed(1)}%`
                  : "0%"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Selected App Profiler */}
      {targetPackage && (
        <div className="rounded-xl border border-emerald-500/30 bg-white p-4 dark:bg-zinc-900/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                App Profiler:
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {targetPackage}
                </span>
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {metrics?.appMetric?.running
                  ? `Running • PID${metrics.appMetric.pids.length > 1 ? "s" : ""}: ${metrics.appMetric.pids.join(", ")}`
                  : "App process is not currently running on the device."}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                metrics?.appMetric?.running
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
              }`}
            >
              {metrics?.appMetric?.running ? "Running" : "Stopped"}
            </span>
          </div>

          {metrics?.appMetric?.running ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  App CPU
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  {metrics.appMetric.cpuPercent.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  PSS RAM
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-600 dark:text-sky-400">
                  {metrics.appMetric.pssMb.toFixed(1)} MB
                </div>
              </div>
              <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  RSS RAM
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  {metrics.appMetric.rssMb.toFixed(1)} MB
                </div>
              </div>
              <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  Java Heap
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {metrics.appMetric.javaHeapMb !== null
                    ? `${metrics.appMetric.javaHeapMb.toFixed(1)} MB`
                    : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  Native Heap
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-violet-600 dark:text-violet-400">
                  {metrics.appMetric.nativeHeapMb !== null
                    ? `${metrics.appMetric.nativeHeapMb.toFixed(1)} MB`
                    : "—"}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Launch the app on the device to inspect live PSS/RSS, heap, and CPU usage.
            </div>
          )}

          {appRamHistory.length >= 2 && (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  App PSS RAM History (MB)
                </div>
                <Sparkline
                  values={appRamHistory}
                  max={appMaxRam}
                  color="#0ea5e9"
                  fill="rgba(14, 165, 233, 0.14)"
                />
              </div>
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  App CPU History (%)
                </div>
                <Sparkline
                  values={appCpuHistory}
                  max={100}
                  color="#10b981"
                  fill="rgba(16, 185, 129, 0.14)"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top Processes Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Top Processes
          </h3>
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={procSearch}
              onChange={(e) => setProcSearch(e.target.value)}
              placeholder="Filter process or PID…"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-2.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:bg-zinc-950/60 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2">PID</th>
                <th className="px-4 py-2">User</th>
                <th className="px-4 py-2 text-right">CPU %</th>
                <th className="px-4 py-2 text-right">MEM %</th>
                <th className="px-4 py-2 text-right">RES (MB)</th>
                <th className="px-4 py-2">Process / Package</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-mono text-[11px] dark:divide-zinc-800/80">
              {filteredProcs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center font-sans text-xs text-zinc-400">
                    {activeSerial ? "No process data yet." : "Connect a device to view processes."}
                  </td>
                </tr>
              ) : (
                filteredProcs.map((p) => {
                  const isTarget =
                    targetPackage &&
                    (p.name === targetPackage || p.name.startsWith(`${targetPackage}:`));
                  return (
                    <tr
                      key={`${p.pid}-${p.name}`}
                      onClick={() => {
                        if (p.name.includes(".") && !p.name.startsWith("[")) {
                          setTargetPackage(p.name.split(":")[0]);
                        }
                      }}
                      className={`cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                        isTarget ? "bg-emerald-500/10" : ""
                      }`}
                    >
                      <td className="px-4 py-2 text-zinc-500">{p.pid}</td>
                      <td className="px-4 py-2 text-zinc-500">{p.user}</td>
                      <td
                        className={`px-4 py-2 text-right font-semibold ${
                          p.cpuPercent >= 20
                            ? "text-red-500"
                            : p.cpuPercent >= 5
                              ? "text-amber-500"
                              : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {p.cpuPercent.toFixed(1)}
                      </td>
                      <td className="px-4 py-2 text-right text-zinc-600 dark:text-zinc-300">
                        {p.memPercent.toFixed(1)}
                      </td>
                      <td className="px-4 py-2 text-right text-sky-600 dark:text-sky-400">
                        {p.resMb.toFixed(1)}
                      </td>
                      <td className="max-w-[340px] truncate px-4 py-2 text-zinc-800 dark:text-zinc-200">
                        {p.name}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
