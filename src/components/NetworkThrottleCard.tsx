import { useCallback, useEffect, useState } from "react";
import { Gauge, RefreshCw, RotateCcw, WifiOff } from "lucide-react";
import { api } from "../lib/tauri";
import type {
  NetworkDropConfig,
  NetworkDropEvent,
  NetworkThrottleStatus,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";
import { DisconnectSimPanel } from "./network-throttle/DisconnectSimPanel";
import { SlowNetworkPanel } from "./network-throttle/SlowNetworkPanel";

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
    const cycleCount = overrideSeconds
      ? 1
      : Math.max(1, Math.min(20, Math.round(Number(cycles) || 1)));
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
        <SlowNetworkPanel
          activeSerial={activeSerial}
          isEmulator={isEmulator}
          throttle={throttle}
          throttleBusy={throttleBusy}
          selectedSpeed={selectedSpeed}
          selectedDelay={selectedDelay}
          customSpeed={customSpeed}
          customDelay={customDelay}
          onSelectSpeed={setSelectedSpeed}
          onSelectDelay={setSelectedDelay}
          onCustomSpeedChange={setCustomSpeed}
          onCustomDelayChange={setCustomDelay}
          onApplyThrottle={(speedArg, delayArg) =>
            void handleApplyThrottle(speedArg, delayArg)
          }
        />

        <DisconnectSimPanel
          activeSerial={activeSerial}
          dropMode={dropMode}
          dropSeconds={dropSeconds}
          cycles={cycles}
          gapSeconds={gapSeconds}
          dropRunning={dropRunning}
          dropEvent={dropEvent}
          onDropModeChange={setDropMode}
          onDropSecondsChange={setDropSeconds}
          onCyclesChange={setCycles}
          onGapSecondsChange={setGapSeconds}
          onStartDrop={(overrideSeconds) => void startDrop(overrideSeconds)}
          onStopDrop={() => void handleStopDrop()}
        />
      </div>
    </section>
  );
}
