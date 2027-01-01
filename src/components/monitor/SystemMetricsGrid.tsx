import { Cpu, HardDrive, MemoryStick } from "lucide-react";
import type { DeviceMetrics } from "../../lib/types";
import { Sparkline } from "./Sparkline";

interface SystemMetricsGridProps {
  metrics: DeviceMetrics | null;
  cpuHistory: number[];
  ramHistory: number[];
}

export function SystemMetricsGrid({
  metrics,
  cpuHistory,
  ramHistory,
}: SystemMetricsGridProps) {
  return (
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
  );
}
