import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  Loader2,
  Play,
  RotateCcw,
  Thermometer,
} from "lucide-react";
import type { BatteryStatus } from "../../lib/types";
import { BATTERY_PRESETS, powerSourceLabel } from "./constants";

export interface BatterySimulatorCardProps {
  battery: BatteryStatus | null;
  simLevel: number;
  simCharging: boolean;
  simTempC: string;
  disabled: boolean;
  busyKey: string | null;
  onSimLevelChange: (level: number) => void;
  onSimChargingChange: (charging: boolean) => void;
  onSimTempCChange: (temp: string) => void;
  onApply: () => void;
  onReset: () => void;
}

export function BatterySimulatorCard({
  battery,
  simLevel,
  simCharging,
  simTempC,
  disabled,
  busyKey,
  onSimLevelChange,
  onSimChargingChange,
  onSimTempCChange,
  onApply,
  onReset,
}: BatterySimulatorCardProps) {
  const batteryLevel = battery?.level ?? null;
  const BatteryIcon =
    battery?.status === "Charging"
      ? BatteryCharging
      : batteryLevel !== null && batteryLevel <= 20
        ? BatteryLow
        : BatteryFull;

  return (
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
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Level</p>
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
          onChange={(e) => onSimLevelChange(Number(e.target.value))}
          className="w-full accent-emerald-500"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {BATTERY_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              onClick={() => onSimLevelChange(preset)}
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
              onClick={() => onSimChargingChange(true)}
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
              onClick={() => onSimChargingChange(false)}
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
            onChange={(e) => onSimTempCChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Actions */}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={disabled || busyKey !== null}
          onClick={onApply}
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
          onClick={onReset}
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
  );
}
