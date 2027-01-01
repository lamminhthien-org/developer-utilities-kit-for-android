import { useEffect, useState } from "react";
import { Loader2, MonitorPlay, Play, Square } from "lucide-react";
import { api } from "../../lib/tauri";
import { useDevicesStore } from "../../store/devices";
import { SCRCPY_PRESETS, useSettingsStore } from "../../store/settings";
import { formatError, useUiStore } from "../../store/ui";
import { BITRATE_OPTIONS, SCRCPY_TOGGLES } from "./constants";

interface ScrcpyLauncherCardProps {
  activeSerial: string | null;
}

export function ScrcpyLauncherCard({ activeSerial }: ScrcpyLauncherCardProps) {
  const scrcpySessions = useDevicesStore((s) => s.scrcpySessions);
  const refreshScrcpySessions = useDevicesStore((s) => s.refreshScrcpySessions);

  const scrcpyPreset = useSettingsStore((s) => s.scrcpyPreset);
  const scrcpyOptions = useSettingsStore((s) => s.scrcpyOptions);
  const applyPreset = useSettingsStore((s) => s.applyPreset);
  const updateScrcpyOptions = useSettingsStore((s) => s.updateScrcpyOptions);

  const addToast = useUiStore((s) => s.addToast);

  const [previewArgs, setPreviewArgs] = useState<string[]>([]);
  const [launching, setLaunching] = useState(false);

  const activeSession = activeSerial
    ? scrcpySessions.find((s) => s.serial === activeSerial)
    : undefined;

  useEffect(() => {
    const serial = activeSerial ?? "DEVICE_SERIAL";
    let cancelled = false;
    api
      .buildScrcpyArgs({ serial, ...scrcpyOptions })
      .then((args) => {
        if (!cancelled) setPreviewArgs(args);
      })
      .catch(() => {
        if (!cancelled) setPreviewArgs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSerial, scrcpyOptions]);

  useEffect(() => {
    void refreshScrcpySessions();
  }, [refreshScrcpySessions]);

  const handleLaunchScrcpy = async () => {
    if (!activeSerial) return;
    setLaunching(true);
    try {
      const session = await api.launchScrcpy({
        serial: activeSerial,
        ...scrcpyOptions,
      });
      addToast({
        kind: "success",
        title: "scrcpy launched",
        message: `PID ${session.pid} on ${activeSerial}`,
      });
      await refreshScrcpySessions();
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to launch scrcpy",
        message: formatError(err),
      });
    } finally {
      setLaunching(false);
    }
  };

  const handleStopScrcpy = async (serial: string) => {
    setLaunching(true);
    try {
      await api.stopScrcpy(serial);
      addToast({ kind: "info", title: `Stopped scrcpy on ${serial}` });
      await refreshScrcpySessions();
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to stop scrcpy",
        message: formatError(err),
      });
    } finally {
      setLaunching(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <MonitorPlay className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              scrcpy Mirroring
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Low-latency screen &amp; input control
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeSession && (
            <button
              type="button"
              onClick={() => void handleStopScrcpy(activeSession.serial)}
              disabled={launching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-400"
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLaunchScrcpy()}
            disabled={!activeSerial || launching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
          >
            {launching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Launch scrcpy
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCRCPY_PRESETS.map((preset) => {
          const selected = scrcpyPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={`rounded-lg border p-2.5 text-left transition-all ${
                selected
                  ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:border-zinc-700"
              }`}
            >
              <div className="text-xs font-semibold">{preset.label}</div>
              <div className="mt-0.5 text-[10px] opacity-75">
                {preset.description}
              </div>
            </button>
          );
        })}
      </div>

      {/* Parameters */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            <span>Max Size</span>
            <span className="font-mono text-zinc-900 dark:text-zinc-200">
              {scrcpyOptions.maxSize ?? "Native"}
            </span>
          </label>
          <input
            type="range"
            min={0}
            max={2160}
            step={120}
            value={scrcpyOptions.maxSize ?? 0}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateScrcpyOptions({ maxSize: v === 0 ? null : v });
            }}
            className="w-full accent-emerald-500"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            <span>Max FPS</span>
            <span className="font-mono text-zinc-900 dark:text-zinc-200">
              {scrcpyOptions.maxFps ?? 60}
            </span>
          </label>
          <input
            type="range"
            min={15}
            max={120}
            step={15}
            value={scrcpyOptions.maxFps ?? 60}
            onChange={(e) =>
              updateScrcpyOptions({ maxFps: Number(e.target.value) })
            }
            className="w-full accent-emerald-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            Video Bitrate
          </label>
          <select
            value={scrcpyOptions.videoBitRate ?? "8M"}
            onChange={(e) =>
              updateScrcpyOptions({ videoBitRate: e.target.value })
            }
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            {BITRATE_OPTIONS.map((b) => (
              <option key={b} value={b}>
                {b}bps
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Toggles */}
      <div className="mt-4 flex flex-wrap gap-2">
        {SCRCPY_TOGGLES.map((t) => {
          const enabled = scrcpyOptions[t.key];
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => updateScrcpyOptions({ [t.key]: !enabled })}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                enabled
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Live CLI preview */}
      <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-950 px-3 py-2.5 font-mono text-[11px] text-emerald-400 dark:border-zinc-800">
        <span className="select-none text-zinc-500">$ </span>
        scrcpy {previewArgs.join(" ")}
      </div>

      {/* Active sessions */}
      {scrcpySessions.length > 0 && (
        <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Active Sessions ({scrcpySessions.length})
          </h4>
          <div className="space-y-1.5">
            {scrcpySessions.map((s) => (
              <div
                key={s.serial}
                className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-950/60"
              >
                <div className="flex items-center gap-2 font-mono">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-zinc-900 dark:text-zinc-100">
                    {s.serial}
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    PID {s.pid}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleStopScrcpy(s.serial)}
                  className="rounded px-2 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  Stop
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
