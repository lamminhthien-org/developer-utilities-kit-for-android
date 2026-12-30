import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  ChevronLeft,
  Circle,
  Home,
  LayoutGrid,
  Loader2,
  Monitor,
  MonitorPlay,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Square,
  Sun,
  Terminal,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { DisplayInfo } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { SCRCPY_PRESETS, useSettingsStore } from "../store/settings";
import { formatError, useUiStore } from "../store/ui";

const RESOLUTION_PRESETS = ["1080x2400", "720x1600", "1440x3200"];
const BITRATE_OPTIONS = ["2M", "4M", "8M", "12M", "16M", "24M"];

const HARDWARE_KEYS = [
  { label: "Back", keycode: 4, icon: ChevronLeft },
  { label: "Home", keycode: 3, icon: Home },
  { label: "Recents", keycode: 187, icon: LayoutGrid },
  { label: "Power", keycode: 26, icon: Power },
  { label: "Vol +", keycode: 24, icon: Volume2 },
  { label: "Vol −", keycode: 25, icon: Volume1 },
  { label: "Wakeup", keycode: 224, icon: Sun },
  { label: "Mute", keycode: 164, icon: VolumeX },
];

export function ControlPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const scrcpySessions = useDevicesStore((s) => s.scrcpySessions);
  const refreshScrcpySessions = useDevicesStore((s) => s.refreshScrcpySessions);

  const scrcpyPreset = useSettingsStore((s) => s.scrcpyPreset);
  const scrcpyOptions = useSettingsStore((s) => s.scrcpyOptions);
  const applyPreset = useSettingsStore((s) => s.applyPreset);
  const updateScrcpyOptions = useSettingsStore((s) => s.updateScrcpyOptions);

  const addToast = useUiStore((s) => s.addToast);

  const [previewArgs, setPreviewArgs] = useState<string[]>([]);
  const [launching, setLaunching] = useState(false);

  const [displayInfo, setDisplayInfo] = useState<DisplayInfo | null>(null);
  const [customRes, setCustomRes] = useState("");
  const [customDpi, setCustomDpi] = useState(420);
  const [displayBusy, setDisplayBusy] = useState(false);

  const [mediaBusy, setMediaBusy] = useState<"shot" | "rec" | null>(null);
  const [shellCmd, setShellCmd] = useState("");
  const [shellOut, setShellOut] = useState("");
  const [shellBusy, setShellBusy] = useState(false);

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

  const loadDisplayInfo = useCallback(async () => {
    if (!activeSerial) {
      setDisplayInfo(null);
      return;
    }
    try {
      const info = await api.getDisplayInfo(activeSerial);
      setDisplayInfo(info);
      const density = info.overrideDensity ?? info.physicalDensity;
      if (density) setCustomDpi(density);
      const size = info.overrideSize ?? info.physicalSize;
      if (size) setCustomRes(size);
    } catch {
      // silent if device offline
    }
  }, [activeSerial]);

  useEffect(() => {
    void loadDisplayInfo();
    void refreshScrcpySessions();
  }, [loadDisplayInfo, refreshScrcpySessions]);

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

  const handleSetResolution = async (size: string) => {
    if (!activeSerial) return;
    setDisplayBusy(true);
    try {
      const res = await api.setResolution(activeSerial, size);
      if (res.success) {
        addToast({
          kind: "success",
          title: size === "reset" ? "Resolution reset" : `Resolution set to ${size}`,
        });
        await loadDisplayInfo();
      } else {
        addToast({
          kind: "error",
          title: "Failed to set resolution",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set resolution",
        message: formatError(err),
      });
    } finally {
      setDisplayBusy(false);
    }
  };

  const handleSetDensity = async (density: number | null) => {
    if (!activeSerial) return;
    setDisplayBusy(true);
    try {
      const res = await api.setDensity(activeSerial, density);
      if (res.success) {
        addToast({
          kind: "success",
          title: density === null ? "Density reset" : `Density set to ${density} dpi`,
        });
        await loadDisplayInfo();
      } else {
        addToast({
          kind: "error",
          title: "Failed to set density",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set density",
        message: formatError(err),
      });
    } finally {
      setDisplayBusy(false);
    }
  };

  const handleKeyevent = async (keycode: number, label: string) => {
    if (!activeSerial) return;
    try {
      await api.sendKeyevent(activeSerial, keycode);
      addToast({ kind: "info", title: `Sent ${label} (${keycode})` }, 1400);
    } catch (err) {
      addToast({
        kind: "error",
        title: `Key ${label} failed`,
        message: formatError(err),
      });
    }
  };

  const handleScreenshot = async () => {
    if (!activeSerial) return;
    setMediaBusy("shot");
    try {
      const savedPath = await api.takeScreenshot(activeSerial);
      addToast({
        kind: "success",
        title: "Screenshot saved",
        message: savedPath,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Screenshot failed",
        message: formatError(err),
      });
    } finally {
      setMediaBusy(null);
    }
  };

  const handleRecordClip = async () => {
    if (!activeSerial) return;
    setMediaBusy("rec");
    addToast(
      { kind: "info", title: "Recording 10s screen clip…" },
      3000,
    );
    try {
      const savedPath = await api.recordScreenClip(activeSerial, 10);
      addToast({
        kind: "success",
        title: "Clip recorded",
        message: savedPath,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Recording failed",
        message: formatError(err),
      });
    } finally {
      setMediaBusy(null);
    }
  };

  const handleRunShell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSerial || !shellCmd.trim()) return;
    setShellBusy(true);
    try {
      const res = await api.runShellCommand(activeSerial, shellCmd.trim());
      setShellOut(
        [res.stdout, res.stderr].filter(Boolean).join("\n") ||
          res.message ||
          "(no output)",
      );
    } catch (err) {
      setShellOut(`Error: ${formatError(err)}`);
    } finally {
      setShellBusy(false);
    }
  };

  const toggles: Array<{
    key:
      | "noAudio"
      | "alwaysOnTop"
      | "turnScreenOff"
      | "stayAwake"
      | "showTouches"
      | "borderless";
    label: string;
  }> = [
    { key: "noAudio", label: "No Audio" },
    { key: "alwaysOnTop", label: "Always on Top" },
    { key: "turnScreenOff", label: "Turn Screen Off" },
    { key: "stayAwake", label: "Stay Awake" },
    { key: "showTouches", label: "Show Touches" },
    { key: "borderless", label: "Borderless" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Control Center
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? `Targeting ${activeSerial}`
              : "Select an active device in the sidebar to control."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left 2 cols: scrcpy Launcher */}
        <div className="space-y-5 lg:col-span-2">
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
              {toggles.map((t) => {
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

          {/* Media & Quick Shell */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Terminal className="h-4 w-4 text-emerald-500" />
                Media &amp; Quick ADB Shell
              </h3>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleScreenshot()}
                  disabled={!activeSerial || mediaBusy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {mediaBusy === "shot" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  Screenshot
                </button>
                <button
                  type="button"
                  onClick={() => void handleRecordClip()}
                  disabled={!activeSerial || mediaBusy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {mediaBusy === "rec" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-red-500" />
                  )}
                  Record 10s
                </button>
              </div>
            </div>

            <form onSubmit={handleRunShell} className="mt-4 flex gap-2">
              <input
                type="text"
                value={shellCmd}
                onChange={(e) => setShellCmd(e.target.value)}
                placeholder="getprop ro.product.model"
                className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={!activeSerial || shellBusy || !shellCmd.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-600"
              >
                {shellBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Run
              </button>
            </form>

            {shellOut && (
              <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 dark:border-zinc-800">
                {shellOut}
              </pre>
            )}
          </section>
        </div>

        {/* Right col: Display & Hardware Keys */}
        <div className="space-y-5">
          {/* Display card */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Monitor className="h-4 w-4 text-emerald-500" />
                Display
              </h3>
              <button
                type="button"
                onClick={() => void loadDisplayInfo()}
                disabled={!activeSerial}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                title="Refresh display info"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-zinc-100 bg-zinc-50 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
              <div>
                <span className="text-zinc-400">Physical</span>
                <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                  {displayInfo?.physicalSize ?? "—"}
                </p>
              </div>
              <div>
                <span className="text-zinc-400">Override</span>
                <p className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                  {displayInfo?.overrideSize ?? "None"}
                </p>
              </div>
              <div>
                <span className="text-zinc-400">Physical DPI</span>
                <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                  {displayInfo?.physicalDensity ?? "—"}
                </p>
              </div>
              <div>
                <span className="text-zinc-400">Override DPI</span>
                <p className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                  {displayInfo?.overrideDensity ?? "None"}
                </p>
              </div>
            </div>

            {/* Quick resolution presets */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {RESOLUTION_PRESETS.map((res) => (
                <button
                  key={res}
                  type="button"
                  disabled={!activeSerial || displayBusy}
                  onClick={() => void handleSetResolution(res)}
                  className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[10px] font-medium text-zinc-700 hover:border-emerald-500/50 hover:text-emerald-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  {res}
                </button>
              ))}
            </div>

            {/* Custom WxH */}
            <div className="mt-3 flex gap-1.5">
              <input
                type="text"
                value={customRes}
                onChange={(e) => setCustomRes(e.target.value)}
                placeholder="1080x2400"
                className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="button"
                disabled={!activeSerial || displayBusy || !customRes.trim()}
                onClick={() => void handleSetResolution(customRes.trim())}
                className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                Set
              </button>
              <button
                type="button"
                disabled={!activeSerial || displayBusy}
                onClick={() => void handleSetResolution("reset")}
                title="Reset resolution"
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* DPI slider */}
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-600 dark:text-zinc-400">
                  Density (DPI)
                </span>
                <span className="font-mono text-zinc-900 dark:text-zinc-200">
                  {customDpi}
                </span>
              </div>
              <input
                type="range"
                min={160}
                max={640}
                step={20}
                value={customDpi}
                onChange={(e) => setCustomDpi(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  disabled={!activeSerial || displayBusy}
                  onClick={() => void handleSetDensity(customDpi)}
                  className="flex-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
                >
                  Apply {customDpi} DPI
                </button>
                <button
                  type="button"
                  disabled={!activeSerial || displayBusy}
                  onClick={() => void handleSetDensity(null)}
                  title="Reset density"
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Reset
                </button>
              </div>
            </div>
          </section>

          {/* Hardware keys card */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Hardware Keys
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {HARDWARE_KEYS.map((k) => {
                const Icon = k.icon;
                return (
                  <button
                    key={k.keycode}
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => void handleKeyevent(k.keycode, k.label)}
                    className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-700 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:text-emerald-400"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1 text-left">{k.label}</span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {k.keycode}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
