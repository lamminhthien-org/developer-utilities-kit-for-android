import { Activity, Info, Loader2, Zap } from "lucide-react";
import type { NetworkThrottleStatus } from "../../lib/types";
import {
  DELAY_PRESETS,
  SPEED_PRESETS,
  formatBps,
  formatLatency,
} from "./constants";

interface SlowNetworkPanelProps {
  activeSerial: string | null;
  isEmulator: boolean;
  throttle: NetworkThrottleStatus | null;
  throttleBusy: boolean;
  selectedSpeed: string;
  selectedDelay: string;
  customSpeed: string;
  customDelay: string;
  onSelectSpeed: (speed: string) => void;
  onSelectDelay: (delay: string) => void;
  onCustomSpeedChange: (val: string) => void;
  onCustomDelayChange: (val: string) => void;
  onApplyThrottle: (speedArg?: string, delayArg?: string) => void;
}

export function SlowNetworkPanel({
  activeSerial,
  isEmulator,
  throttle,
  throttleBusy,
  selectedSpeed,
  selectedDelay,
  customSpeed,
  customDelay,
  onSelectSpeed,
  onSelectDelay,
  onCustomSpeedChange,
  onCustomDelayChange,
  onApplyThrottle,
}: SlowNetworkPanelProps) {
  return (
    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
          <Activity className="h-3.5 w-3.5 text-emerald-500" />
          Slow Network Throttle (Bandwidth &amp; Latency)
        </h4>
        <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
          {isEmulator ? "adb emu network" : "Emulator only"}
        </span>
      </div>

      {!isEmulator ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Bandwidth &amp; latency throttling via <code className="font-mono">adb emu network</code> is only supported on Android Emulators. Use the{" "}
            <strong>Sudden Disconnect &amp; Reconnect</strong> panel on the right for physical devices.
          </span>
        </div>
      ) : (
        <>
          {/* Current status summary */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-md border border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-[10px] text-zinc-500">Download</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {formatBps(throttle?.downloadBps)}
              </div>
            </div>
            <div className="rounded-md border border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-[10px] text-zinc-500">Upload</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {formatBps(throttle?.uploadBps)}
              </div>
            </div>
            <div className="rounded-md border border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-[10px] text-zinc-500">Latency</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {formatLatency(throttle?.minLatencyMs, throttle?.maxLatencyMs)}
              </div>
            </div>
          </div>

          {/* Speed preset pills */}
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Speed Preset
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SPEED_PRESETS.map((preset) => {
                const active = !customSpeed.trim() && selectedSpeed === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSelectSpeed(preset.id);
                      onCustomSpeedChange("");
                    }}
                    title={preset.detail}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-emerald-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Delay preset pills */}
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Latency Preset
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DELAY_PRESETS.map((preset) => {
                const active = !customDelay.trim() && selectedDelay === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSelectDelay(preset.id);
                      onCustomDelayChange("");
                    }}
                    title={preset.detail}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-amber-500 bg-amber-500 text-white"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-amber-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom overrides + Apply */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <input
              type="text"
              value={customSpeed}
              onChange={(e) => onCustomSpeedChange(e.target.value)}
              placeholder="Custom speed (e.g. 500:250)"
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <input
              type="text"
              value={customDelay}
              onChange={(e) => onCustomDelayChange(e.target.value)}
              placeholder="Custom delay ms (e.g. 800:1500)"
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!activeSerial || throttleBusy}
              onClick={() => onApplyThrottle()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-600 disabled:opacity-50"
            >
              {throttleBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5" />
              )}
              Apply Throttle
            </button>
            <button
              type="button"
              disabled={!activeSerial || throttleBusy}
              onClick={() => {
                onSelectSpeed("edge");
                onSelectDelay("edge");
                onCustomSpeedChange("");
                onCustomDelayChange("");
                onApplyThrottle("edge", "edge");
              }}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
            >
              Quick: Slow 2G
            </button>
          </div>
        </>
      )}
    </div>
  );
}
