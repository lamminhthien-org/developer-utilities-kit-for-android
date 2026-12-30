import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Gauge,
  Info,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Unplug,
  WifiOff,
  Zap,
} from "lucide-react";
import { api } from "../lib/tauri";
import type {
  NetworkDropConfig,
  NetworkDropEvent,
  NetworkThrottleStatus,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

const SPEED_PRESETS = [
  { id: "full", label: "Full", detail: "No limit" },
  { id: "lte", label: "LTE", detail: "~50 Mbps" },
  { id: "hsdpa", label: "HSDPA", detail: "~14 Mbps" },
  { id: "umts", label: "3G UMTS", detail: "~384 kbps" },
  { id: "edge", label: "2G EDGE", detail: "~240 kbps" },
  { id: "gprs", label: "2G GPRS", detail: "~50 kbps" },
  { id: "gsm", label: "GSM", detail: "~14 kbps" },
];

const DELAY_PRESETS = [
  { id: "none", label: "0 ms", detail: "No delay" },
  { id: "lte", label: "LTE", detail: "35-200 ms" },
  { id: "hsdpa", label: "HSDPA", detail: "100-500 ms" },
  { id: "umts", label: "3G UMTS", detail: "150-550 ms" },
  { id: "edge", label: "2G EDGE", detail: "300-1000 ms" },
  { id: "gprs", label: "2G GPRS", detail: "150-550 ms" },
];

const DROP_MODES: Array<{
  id: NetworkDropConfig["mode"];
  label: string;
  desc: string;
}> = [
  { id: "airplane", label: "Airplane Mode", desc: "Drops Wi-Fi & mobile data" },
  { id: "wifi", label: "Wi-Fi Only", desc: "Toggles svc wifi off/on" },
  { id: "data", label: "Mobile Data", desc: "Toggles svc data off/on" },
];

const QUICK_DROP_SECONDS = [1, 2, 3, 5, 10];

function formatBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return "—";
  if (bps === 0) return "Unlimited";
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(0)} kbps`;
  return `${bps} bps`;
}

function formatLatency(
  minMs: number | null | undefined,
  maxMs: number | null | undefined,
): string {
  if (minMs === null || minMs === undefined) return "—";
  if (minMs === 0 && (!maxMs || maxMs === 0)) return "0 ms";
  if (maxMs && maxMs !== minMs) return `${minMs}–${maxMs} ms`;
  return `${minMs} ms`;
}

export function NetworkThrottleCard({
  onNetworkChanged,
}: {
  onNetworkChanged?: () => void;
}) {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const devices = useDevicesStore((s) => s.devices);
  const addToast = useUiStore((s) => s.addToast);

  const activeDevice = devices.find((d) => d.serial === activeSerial) ?? null;
  const isEmulator =
    activeDevice?.transport === "emulator" ||
    Boolean(activeSerial?.startsWith("emulator-"));

  // Throttle state (emulator speed & latency)
  const [throttle, setThrottle] = useState<NetworkThrottleStatus | null>(null);
  const [throttleLoading, setThrottleLoading] = useState(false);
  const [throttleBusy, setThrottleBusy] = useState(false);
  const [selectedSpeed, setSelectedSpeed] = useState("full");
  const [selectedDelay, setSelectedDelay] = useState("none");
  const [customSpeed, setCustomSpeed] = useState("");
  const [customDelay, setCustomDelay] = useState("");

  // Sudden disconnect & reconnect state
  const [dropMode, setDropMode] = useState<NetworkDropConfig["mode"]>("airplane");
  const [dropSeconds, setDropSeconds] = useState("3");
  const [cycles, setCycles] = useState("1");
  const [gapSeconds, setGapSeconds] = useState("2");
  const [dropRunning, setDropRunning] = useState(false);
  const [dropEvent, setDropEvent] = useState<NetworkDropEvent | null>(null);

  const loadThrottle = useCallback(async () => {
    if (!activeSerial) {
      setThrottle(null);
      return;
    }
    setThrottleLoading(true);
    try {
      const status = await api.getNetworkThrottle(activeSerial);
      setThrottle(status);
    } catch {
      // silent if offline
    } finally {
      setThrottleLoading(false);
    }
  }, [activeSerial]);

  useEffect(() => {
    void loadThrottle();
  }, [loadThrottle]);

  // Listen for live disconnect/reconnect progress events
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    api
      .onNetworkDropEvent((evt) => {
        setDropEvent(evt);
        if (
          evt.stage === "completed" ||
          evt.stage === "cancelled" ||
          evt.stage === "error"
        ) {
          setDropRunning(false);
          onNetworkChanged?.();
          if (evt.stage === "completed") {
            addToast({
              kind: "success",
              title: "Disconnect simulation finished",
              message: evt.message,
            });
          } else if (evt.stage === "error") {
            addToast({
              kind: "error",
              title: "Disconnect simulation failed",
              message: evt.message,
            });
          } else {
            addToast({
              kind: "info",
              title: "Simulation cancelled",
              message: evt.message,
            });
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [addToast, onNetworkChanged]);

  const handleApplyThrottle = async (speedArg?: string, delayArg?: string) => {
    if (!activeSerial) return;
    const speed = (speedArg ?? (customSpeed.trim() || selectedSpeed)).trim();
    const delay = (delayArg ?? (customDelay.trim() || selectedDelay)).trim();
    setThrottleBusy(true);
    try {
      const status = await api.setNetworkThrottle(activeSerial, speed, delay);
      setThrottle(status);
      addToast({
        kind: "success",
        title: "Network throttle applied",
        message: `Speed: ${speed} · Delay: ${delay}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Throttle failed",
        message: formatError(err),
      });
    } finally {
      setThrottleBusy(false);
    }
  };

  const handleResetThrottle = async () => {
    if (!activeSerial) return;
    setThrottleBusy(true);
    try {
      const status = await api.resetNetworkThrottle(activeSerial);
      setThrottle(status);
      setSelectedSpeed("full");
      setSelectedDelay("none");
      setCustomSpeed("");
      setCustomDelay("");
      addToast({
        kind: "success",
        title: "Network throttle reset",
        message: "Speed restored to full, latency to 0 ms.",
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Reset failed",
        message: formatError(err),
      });
    } finally {
      setThrottleBusy(false);
    }
  };

  const startDrop = async (overrideSeconds?: number) => {
    if (!activeSerial) return;
    const secs = overrideSeconds ?? Number(dropSeconds);
    if (!Number.isFinite(secs) || secs < 0.2 || secs > 120) {
      addToast({
        kind: "warning",
        title: "Invalid drop duration",
        message: "Enter a duration between 0.2 and 120 seconds.",
      });
      return;
    }
    const cycleCount = overrideSeconds ? 1 : Math.max(1, Math.min(20, Math.round(Number(cycles) || 1)));
    const gapSecs = Math.max(0.5, Math.min(60, Number(gapSeconds) || 2));

    setDropRunning(true);
    setDropEvent({
      stage: "dropping",
      mode: dropMode,
      currentCycle: 1,
      totalCycles: cycleCount,
      remainingMs: Math.round(secs * 1000),
      message: `Starting ${secs.toFixed(1)}s disconnect via ${dropMode}...`,
    });

    try {
      await api.startNetworkDropSim({
        serial: activeSerial,
        mode: dropMode,
        dropDurationMs: Math.round(secs * 1000),
        cycles: cycleCount,
        reconnectGapMs: Math.round(gapSecs * 1000),
      });
    } catch (err) {
      setDropRunning(false);
      addToast({
        kind: "error",
        title: "Could not start drop test",
        message: formatError(err),
      });
    }
  };

  const handleStopDrop = async () => {
    try {
      await api.stopNetworkDropSim();
    } catch (err) {
      addToast({
        kind: "error",
        title: "Cancel failed",
        message: formatError(err),
      });
    }
  };

  const isThrottled = Boolean(
    throttle &&
      ((throttle.downloadBps ?? 0) > 0 ||
        (throttle.uploadBps ?? 0) > 0 ||
        (throttle.minLatencyMs ?? 0) > 0 ||
        (throttle.maxLatencyMs ?? 0) > 0),
  );

  return (
    <section
      data-testid="network-throttle-card"
      className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <Gauge className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Network Throttle &amp; Disconnect Simulator
              </h3>
              {isThrottled && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  Throttled
                </span>
              )}
              {dropRunning && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                  <WifiOff className="h-3 w-3" />
                  Simulating
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Test slow connections (2G/3G/latency) or sudden 2–3s disconnect &amp; auto-reconnect flows.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isEmulator && (
            <button
              type="button"
              onClick={() => void handleResetThrottle()}
              disabled={!activeSerial || throttleBusy}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Full Speed
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadThrottle()}
            disabled={!activeSerial || throttleLoading}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw
              className={`h-3 w-3 ${throttleLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Slow Network Throttle (Speed & Latency) */}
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
                          setSelectedSpeed(preset.id);
                          setCustomSpeed("");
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
                          setSelectedDelay(preset.id);
                          setCustomDelay("");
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
                  onChange={(e) => setCustomSpeed(e.target.value)}
                  placeholder="Custom speed (e.g. 500:250)"
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="text"
                  value={customDelay}
                  onChange={(e) => setCustomDelay(e.target.value)}
                  placeholder="Custom delay ms (e.g. 800:1500)"
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!activeSerial || throttleBusy}
                  onClick={() => void handleApplyThrottle()}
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
                    setSelectedSpeed("edge");
                    setSelectedDelay("edge");
                    setCustomSpeed("");
                    setCustomDelay("");
                    void handleApplyThrottle("edge", "edge");
                  }}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                >
                  Quick: Slow 2G
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right: Sudden Disconnect & Reconnect Simulator */}
        <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <Unplug className="h-3.5 w-3.5 text-rose-500" />
              Sudden Disconnect &amp; Reconnect
            </h4>
            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
              Emulator + Real Device
            </span>
          </div>

          {/* Mode selector */}
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {DROP_MODES.map((m) => {
              const active = dropMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={dropRunning}
                  onClick={() => setDropMode(m.id)}
                  title={m.desc}
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                    active
                      ? "border-rose-500 bg-rose-500 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-rose-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* One-click quick drop buttons */}
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              One-Click Drop &amp; Auto-Reconnect
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DROP_SECONDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!activeSerial || dropRunning}
                  onClick={() => {
                    setDropSeconds(String(s));
                    void startDrop(s);
                  }}
                  className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition-colors hover:border-rose-400 hover:text-rose-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-rose-500 dark:hover:text-rose-400"
                >
                  Drop {s}s
                </button>
              ))}
            </div>
          </div>

          {/* Custom cycle config */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-zinc-500">
                Drop (sec)
              </span>
              <input
                type="number"
                min="0.2"
                max="120"
                step="0.5"
                value={dropSeconds}
                disabled={dropRunning}
                onChange={(e) => setDropSeconds(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-rose-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-zinc-500">
                Cycles
              </span>
              <input
                type="number"
                min="1"
                max="20"
                step="1"
                value={cycles}
                disabled={dropRunning}
                onChange={(e) => setCycles(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-rose-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-zinc-500">
                Gap (sec)
              </span>
              <input
                type="number"
                min="0.5"
                max="60"
                step="0.5"
                value={gapSeconds}
                disabled={dropRunning}
                onChange={(e) => setGapSeconds(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-rose-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="mt-3 flex items-center gap-2">
            {!dropRunning ? (
              <button
                type="button"
                disabled={!activeSerial}
                onClick={() => void startDrop()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-600 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Run Drop Test
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStopDrop()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-200 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                <Square className="h-3.5 w-3.5" />
                Stop &amp; Restore
              </button>
            )}
          </div>

          {/* Live status banner */}
          {dropEvent && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium ${
                dropEvent.stage === "dropping"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                  : dropEvent.stage === "reconnecting" || dropEvent.stage === "waiting"
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : dropEvent.stage === "error"
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              {dropEvent.stage === "dropping" || dropEvent.stage === "reconnecting" ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : dropEvent.stage === "error" ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Info className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{dropEvent.message}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
