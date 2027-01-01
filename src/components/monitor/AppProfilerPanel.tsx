import { AlertTriangle } from "lucide-react";
import type { DeviceMetrics } from "../../lib/types";
import { Sparkline } from "./Sparkline";

interface AppProfilerPanelProps {
  targetPackage: string;
  metrics: DeviceMetrics | null;
  appRamHistory: number[];
  appCpuHistory: number[];
  appMaxRam: number;
}

export function AppProfilerPanel({
  targetPackage,
  metrics,
  appRamHistory,
  appCpuHistory,
  appMaxRam,
}: AppProfilerPanelProps) {
  return (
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
  );
}
