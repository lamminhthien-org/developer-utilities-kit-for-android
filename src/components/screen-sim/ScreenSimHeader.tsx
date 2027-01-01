import { RefreshCw, RotateCcw, Smartphone } from "lucide-react";
import type { DeviceInfo, ScreenSimState } from "../../lib/types";
import { cutoutShortLabel } from "./ScreenSimPrimitives";

interface ScreenSimHeaderProps {
  onlineDevices: DeviceInfo[];
  activeSerial: string | null;
  setActiveSerial: (serial: string | null) => void;
  simState: ScreenSimState | null;
  loadingState: boolean;
  applying: boolean;
  hasOverride: boolean;
  onRefresh: () => void;
  onReset: () => void;
}

export function ScreenSimHeader({
  onlineDevices,
  activeSerial,
  setActiveSerial,
  simState,
  loadingState,
  applying,
  hasOverride,
  onRefresh,
  onReset,
}: ScreenSimHeaderProps) {
  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Screen Simulator
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Simulate Samsung Galaxy S, Galaxy A, OPPO, Vivo, and custom screen
            resolutions, densities, and notch/cutout overlays on any connected ADB device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
            <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
            <select
              value={activeSerial ?? ""}
              onChange={(e) => setActiveSerial(e.target.value || null)}
              disabled={onlineDevices.length === 0}
              className="bg-transparent text-xs font-medium text-zinc-800 outline-none dark:text-zinc-200"
            >
              {onlineDevices.length === 0 ? (
                <option value="">No online devices</option>
              ) : (
                onlineDevices.map((d) => (
                  <option key={d.serial} value={d.serial}>
                    {d.model ? `${d.model} · ${d.serial}` : d.serial}
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={!activeSerial || loadingState}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingState ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={!activeSerial || applying}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All
          </button>
        </div>
      </div>

      {/* Live device state bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Resolution
            </span>
            {simState?.overrideSize && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                Simulated
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {simState?.overrideSize ?? simState?.physicalSize ?? "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Physical: {simState?.physicalSize ?? "—"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Density
            </span>
            {simState?.densityBucket && (
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {simState.densityBucket}
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {simState?.overrideDensity ?? simState?.physicalDensity
              ? `${simState?.overrideDensity ?? simState?.physicalDensity} dpi`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Physical: {simState?.physicalDensity ? `${simState.physicalDensity} dpi` : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Logical Viewport
          </span>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {simState?.viewportDp ?? "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Smallest width:{" "}
            {simState?.smallestWidthDp ? `sw${simState.smallestWidthDp}dp` : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Active Cutout
            </span>
            {hasOverride && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" title="Simulation active" />
            )}
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {cutoutShortLabel(simState?.activeCutoutOverlay ?? null)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {activeSerial
              ? `${simState?.availableCutouts.length ?? 0} overlays supported`
              : "Select a device"}
          </p>
        </div>
      </div>
    </>
  );
}
