import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileArchive,
  Gauge,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Skull,
  Smartphone,
  Timer,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type {
  AppExitReason,
  AppPackage,
  GfxInfoSummary,
  PerfRenderFlags,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type PerfTab = "gfx" | "exit" | "capture";

const TRACE_DURATIONS = [5, 10, 15, 30] as const;

const OVERDRAW_OPTIONS = [
  { value: "false", label: "Off" },
  { value: "show", label: "Show overdraw areas" },
  { value: "show_deuteranomaly", label: "Show for Deuteranomaly" },
] as const;

const PROFILE_GPU_OPTIONS = [
  { value: "false", label: "Off" },
  { value: "visual_bars", label: "On screen as bars" },
  { value: "true", label: "In adb shell dumpsys gfxinfo" },
] as const;

function getReasonBadgeClass(reason: string): string {
  const upper = reason.toUpperCase();
  if (upper.includes("CRASH") || upper.includes("EXCEPTION")) {
    return "bg-red-500/15 text-red-700 ring-1 ring-red-500/25 dark:text-red-400";
  }
  if (upper.includes("ANR")) {
    return "bg-orange-500/15 text-orange-700 ring-1 ring-orange-500/25 dark:text-orange-400";
  }
  if (upper.includes("LOW_MEMORY") || upper.includes("LOW MEMORY") || upper.includes("LMK")) {
    return "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-400";
  }
  if (upper.includes("EXCESSIVE_RESOURCE")) {
    return "bg-yellow-500/15 text-yellow-700 ring-1 ring-yellow-500/25 dark:text-yellow-300";
  }
  if (upper.includes("SIGNALED")) {
    return "bg-violet-500/15 text-violet-700 ring-1 ring-violet-500/25 dark:text-violet-400";
  }
  if (upper.includes("USER")) {
    return "bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/25 dark:text-sky-400";
  }
  return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

function getBucketBarColor(rangeMs: string): string {
  const num = parseFloat(rangeMs.replace(/ms$/i, ""));
  if (Number.isNaN(num)) return "bg-emerald-500";
  if (num <= 16) return "bg-emerald-500";
  if (num <= 32) return "bg-amber-500";
  return "bg-red-500";
}

function formatMs(val: number | null): string {
  if (val === null || val === undefined) return "—";
  return `${Number.isInteger(val) ? val : val.toFixed(1)} ms`;
}

export function PerfProfilerPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<PerfTab>("gfx");
  const [apps, setApps] = useState<AppPackage[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<string | null>(null);
  const [includeSystem, setIncludeSystem] = useState(false);

  // gfxinfo state
  const [gfx, setGfx] = useState<GfxInfoSummary | null>(null);
  const [loadingGfx, setLoadingGfx] = useState(false);
  const [resettingGfx, setResettingGfx] = useState(false);

  // exit-info state
  const [exitInfos, setExitInfos] = useState<AppExitReason[]>([]);
  const [loadingExit, setLoadingExit] = useState(false);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  // trace / bugreport / flags state
  const [traceDuration, setTraceDuration] = useState<number>(10);
  const [capturingTrace, setCapturingTrace] = useState(false);
  const [capturingBugreport, setCapturingBugreport] = useState(false);
  const [lastTracePath, setLastTracePath] = useState<string | null>(null);
  const [flags, setFlags] = useState<PerfRenderFlags>({
    overdraw: "false",
    profileMode: "false",
  });
  const [loadingFlags, setLoadingFlags] = useState(false);
  const [savingFlags, setSavingFlags] = useState(false);

  // Load installed apps for picker
  useEffect(() => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    let cancelled = false;
    api
      .listApps(activeSerial, includeSystem)
      .then((list) => {
        if (!cancelled) {
          setApps(list);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            kind: "error",
            title: "Failed to load apps",
            message: formatError(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSerial, includeSystem, addToast]);

  const loadGfx = useCallback(async () => {
    if (!activeSerial || !selectedPkg) {
      setGfx(null);
      return;
    }
    setLoadingGfx(true);
    try {
      const data = await api.getGfxInfo(activeSerial, selectedPkg);
      setGfx(data);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to fetch gfxinfo",
        message: formatError(err),
      });
    } finally {
      setLoadingGfx(false);
    }
  }, [activeSerial, selectedPkg, addToast]);

  const handleResetGfx = async () => {
    if (!activeSerial || !selectedPkg) return;
    setResettingGfx(true);
    try {
      const res = await api.resetGfxInfo(activeSerial, selectedPkg);
      if (res.success) {
        addToast({
          kind: "success",
          title: "Frame stats reset",
          message: selectedPkg,
        });
        await loadGfx();
      } else {
        addToast({
          kind: "error",
          title: "Reset failed",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Reset failed",
        message: formatError(err),
      });
    } finally {
      setResettingGfx(false);
    }
  };

  const loadExitInfo = useCallback(async () => {
    if (!activeSerial) {
      setExitInfos([]);
      return;
    }
    setLoadingExit(true);
    setExpandedRow(null);
    try {
      const list = await api.getAppExitInfo(activeSerial, selectedPkg);
      setExitInfos(list);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to fetch exit info",
        message: formatError(err),
      });
    } finally {
      setLoadingExit(false);
    }
  }, [activeSerial, selectedPkg, addToast]);

  const loadFlags = useCallback(async () => {
    if (!activeSerial) return;
    setLoadingFlags(true);
    try {
      const f = await api.getPerfRenderFlags(activeSerial);
      setFlags(f);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to read render flags",
        message: formatError(err),
      });
    } finally {
      setLoadingFlags(false);
    }
  }, [activeSerial, addToast]);

  // Auto-load when tab / device / package changes
  useEffect(() => {
    if (!activeSerial) return;
    if (tab === "gfx" && selectedPkg) {
      void loadGfx();
    } else if (tab === "exit") {
      void loadExitInfo();
    } else if (tab === "capture") {
      void loadFlags();
    }
  }, [activeSerial, tab, selectedPkg, loadGfx, loadExitInfo, loadFlags]);

  const handleCaptureTrace = async () => {
    if (!activeSerial) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const chosenPath = await saveDialog({
      title: "Save Perfetto Trace",
      defaultPath: `perfetto-${stamp}.perfetto-trace`,
      filters: [{ name: "Perfetto Trace", extensions: ["perfetto-trace"] }],
    });
    if (!chosenPath) return;

    setCapturingTrace(true);
    try {
      const res = await api.capturePerfettoTrace(
        activeSerial,
        traceDuration,
        chosenPath,
      );
      if (res.success) {
        setLastTracePath(chosenPath);
        addToast({
          kind: "success",
          title: "Perfetto trace saved",
          message: res.message,
        });
      } else {
        addToast({
          kind: "error",
          title: "Perfetto capture failed",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Perfetto capture failed",
        message: formatError(err),
      });
    } finally {
      setCapturingTrace(false);
    }
  };

  const handleCaptureBugreport = async () => {
    if (!activeSerial) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const chosenPath = await saveDialog({
      title: "Save Android Bugreport",
      defaultPath: `bugreport-${stamp}.zip`,
      filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
    });
    if (!chosenPath) return;

    setCapturingBugreport(true);
    try {
      const res = await api.captureBugreport(activeSerial, chosenPath);
      if (res.success) {
        addToast({
          kind: "success",
          title: "Bugreport captured",
          message: res.message,
        });
      } else {
        addToast({
          kind: "error",
          title: "Bugreport failed",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Bugreport failed",
        message: formatError(err),
      });
    } finally {
      setCapturingBugreport(false);
    }
  };

  const handleUpdateFlag = async (
    nextOverdraw: string | null,
    nextProfile: string | null,
  ) => {
    if (!activeSerial) return;
    setSavingFlags(true);
    try {
      const res = await api.setPerfRenderFlags(
        activeSerial,
        nextOverdraw,
        nextProfile,
      );
      if (res.success) {
        setFlags((prev) => ({
          overdraw: nextOverdraw ?? prev.overdraw,
          profileMode: nextProfile ?? prev.profileMode,
        }));
        addToast({
          kind: "success",
          title: "Render flags updated",
          message: "HWUI properties applied on device.",
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to update flags",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to update flags",
        message: formatError(err),
      });
    } finally {
      setSavingFlags(false);
    }
  };

  const maxBucketCount = useMemo(() => {
    if (!gfx || gfx.histogram.length === 0) return 1;
    return Math.max(1, ...gfx.histogram.map((b) => b.count));
  }, [gfx]);

  if (!activeSerial) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-900 dark:text-zinc-600">
          <Smartphone className="h-6 w-6" />
        </div>
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          No active device selected
        </h2>
        <p className="max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
          Connect and select an Android device to inspect frame jank, exit reasons, or capture Perfetto traces.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Gauge className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Performance &amp; Jank Profiler
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Inspect GPU frame jank, historical crash/ANR/LMK exit info, Perfetto traces, bugreports &amp; HWUI debug flags.
            </p>
          </div>
        </div>

        {/* App picker */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={includeSystem}
              onChange={(e) => setIncludeSystem(e.target.checked)}
              className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
            />
            System apps
          </label>
          <div className="w-64">
            <AppSelector
              apps={apps}
              value={selectedPkg}
              onChange={setSelectedPkg}
              allLabel={tab === "exit" ? "All Apps" : "Select an app…"}
              placeholder="Filter package…"
            />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {(
            [
              { id: "gfx", label: "Frame Jank & GPU", icon: BarChart3 },
              { id: "exit", label: "Exit Info (Crash/ANR/LMK)", icon: Skull },
              { id: "capture", label: "Trace, Bugreport & Flags", icon: Activity },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Context actions */}
        {tab === "gfx" && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadGfx()}
              disabled={!selectedPkg || loadingGfx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingGfx ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleResetGfx()}
              disabled={!selectedPkg || resettingGfx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-400 dark:hover:bg-amber-950/50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resettingGfx ? "animate-spin" : ""}`} />
              Reset Stats
            </button>
          </div>
        )}

        {tab === "exit" && (
          <button
            type="button"
            onClick={() => void loadExitInfo()}
            disabled={loadingExit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingExit ? "animate-spin" : ""}`} />
            Refresh
          </button>
        )}
      </div>

      {/* Tab 1: Frame Jank & GPU */}
      {tab === "gfx" && (
        <div className="flex flex-col gap-4">
          {!selectedPkg ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
              <BarChart3 className="h-7 w-7 text-zinc-300 dark:text-zinc-700" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Select a package to profile GPU rendering
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Choose an app from the package picker above to run <code className="font-mono">dumpsys gfxinfo</code>.
              </p>
            </div>
          ) : loadingGfx && !gfx ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-zinc-200 bg-white text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Collecting gfxinfo for {selectedPkg}…
            </div>
          ) : gfx ? (
            <>
              {/* KPI cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Total Frames
                  </p>
                  <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                    {gfx.totalFrames.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Janky Frames
                  </p>
                  <p
                    className={`mt-1 font-mono text-xl font-semibold ${
                      gfx.jankyPercent >= 10
                        ? "text-red-600 dark:text-red-400"
                        : gfx.jankyPercent >= 3
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {gfx.jankyFrames.toLocaleString()}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {gfx.jankyPercent.toFixed(2)}%
                  </p>
                </div>

                {[
                  { label: "P50", value: gfx.p50Ms },
                  { label: "P90", value: gfx.p90Ms },
                  { label: "P95", value: gfx.p95Ms },
                  { label: "P99", value: gfx.p99Ms },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60"
                  >
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      {metric.label} Frame Time
                    </p>
                    <p
                      className={`mt-1 font-mono text-xl font-semibold ${
                        metric.value !== null && metric.value > 32
                          ? "text-red-600 dark:text-red-400"
                          : metric.value !== null && metric.value > 16
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {formatMs(metric.value)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Histogram */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Frame Time Histogram
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Distribution of frame render durations (non-zero buckets).
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                      &le;16ms
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                      17–32ms
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
                      &gt;32ms
                    </span>
                  </div>
                </div>

                {gfx.histogram.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-400">
                    No histogram buckets reported. Interact with the app on device and click Refresh.
                  </p>
                ) : (
                  <div className="overflow-x-auto pb-2">
                    <div className="flex h-48 min-w-max items-end gap-1.5 px-1">
                      {gfx.histogram.map((bucket) => {
                        const pct = Math.max(
                          4,
                          Math.round((bucket.count / maxBucketCount) * 100),
                        );
                        return (
                          <div
                            key={bucket.rangeMs}
                            className="group flex w-10 flex-col items-center gap-1"
                            title={`${bucket.rangeMs}: ${bucket.count} frames`}
                          >
                            <span className="font-mono text-[10px] text-zinc-500 opacity-80 group-hover:font-semibold group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-zinc-100">
                              {bucket.count}
                            </span>
                            <div className="flex h-36 w-full items-end">
                              <div
                                className={`w-full rounded-t-md transition-all group-hover:opacity-90 ${getBucketBarColor(
                                  bucket.rangeMs,
                                )}`}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                            <span className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                              {bucket.rangeMs}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Raw Summary */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Raw gfxinfo Summary
                </h3>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                  {gfx.rawSummary || "(empty)"}
                </pre>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Tab 2: Exit Info */}
      {tab === "exit" && (
        <div className="shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>
              {exitInfos.length} exit record{exitInfos.length === 1 ? "" : "s"}
              {selectedPkg ? ` for ${selectedPkg}` : " (all packages)"}
            </span>
            <span className="text-[11px]">Click a row to expand raw details</span>
          </div>

          {loadingExit && exitInfos.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-zinc-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading historical exit info…
            </div>
          ) : exitInfos.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-1.5 p-6 text-center text-xs text-zinc-500">
              <AlertTriangle className="h-6 w-6 text-zinc-300 dark:text-zinc-700" />
              <p className="font-medium text-zinc-700 dark:text-zinc-300">
                No process exit info found
              </p>
              <p>Requires Android 11+ (API 30) and recorded process exits.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                  <tr>
                    <th className="w-8 px-3 py-2" />
                    <th className="px-3 py-2">Reason</th>
                    <th className="px-3 py-2">Process</th>
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2">PID</th>
                    <th className="px-3 py-2">PSS / RSS</th>
                    <th className="px-3 py-2">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {exitInfos.map((item, idx) => {
                    const expanded = expandedRow === idx;
                    return (
                      <Fragment key={`${item.timestamp}-${item.pid ?? idx}-${idx}`}>
                        <tr
                          onClick={() => setExpandedRow(expanded ? null : idx)}
                          className="cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                        >
                          <td className="px-3 py-2.5 text-zinc-400">
                            {expanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${getReasonBadgeClass(
                                item.reason,
                              )}`}
                            >
                              {item.reason}
                            </span>
                            {item.subreason && item.subreason !== "UNKNOWN" && (
                              <div className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                                {item.subreason}
                              </div>
                            )}
                          </td>
                          <td className="max-w-[220px] truncate px-3 py-2.5 font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                            {item.process}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.timestamp}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.pid ?? "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.pss ?? "—"} / {item.rss ?? "—"}
                          </td>
                          <td className="max-w-[260px] truncate px-3 py-2.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.description ?? "—"}
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="bg-zinc-50/80 dark:bg-zinc-950/60">
                            <td colSpan={7} className="px-4 py-3">
                              <div className="mb-2 flex flex-wrap gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <span>
                                  Status:{" "}
                                  <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                                    {item.status ?? "—"}
                                  </strong>
                                </span>
                                <span>
                                  Importance:{" "}
                                  <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                                    {item.importance ?? "—"}
                                  </strong>
                                </span>
                                <span>
                                  Subreason:{" "}
                                  <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                                    {item.subreason ?? "—"}
                                  </strong>
                                </span>
                              </div>
                              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-white p-2.5 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                                {item.raw}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Trace, Bugreport & HWUI Flags */}
      {tab === "capture" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Perfetto Trace Card */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Timer className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Perfetto System Trace
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Records ftrace, atrace (gfx/view/wm/am/dalvik) &amp; SurfaceFlinger frame timeline.
                  </p>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Trace Duration
                </span>
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                  {TRACE_DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={capturingTrace}
                      onClick={() => setTraceDuration(sec)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        traceDuration === sec
                          ? "bg-emerald-500 text-white shadow-sm"
                          : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-sky-800 dark:text-sky-300">
                <p className="flex items-center gap-1.5 font-medium">
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  Analyze in Perfetto UI
                </p>
                <p className="mt-1 text-[11px] opacity-90">
                  After saving your <code className="font-mono">.perfetto-trace</code> file, open{" "}
                  <a
                    href="https://ui.perfetto.dev"
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono underline hover:opacity-80"
                  >
                    https://ui.perfetto.dev
                  </a>{" "}
                  and drag the file in to inspect frames, CPU scheduling, and jank slices.
                </p>
                {lastTracePath && (
                  <p className="mt-2 truncate font-mono text-[10px] opacity-80" title={lastTracePath}>
                    Last saved: {lastTracePath}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCaptureTrace()}
              disabled={capturingTrace}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60"
            >
              {capturingTrace ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Capturing {traceDuration}s Trace…
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Capture {traceDuration}s Perfetto Trace
                </>
              )}
            </button>
          </div>

          {/* Bugreport Card */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400">
                  <FileArchive className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Full Android Bugreport
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Runs <code className="font-mono">adb bugreport</code> to generate a full diagnostic ZIP archive.
                  </p>
                </div>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Includes system logs, dumpsys output, ANR traces, memory info, and device state.
                Capturing a bugreport typically takes 30–120 seconds depending on the device.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCaptureBugreport()}
              disabled={capturingBugreport}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-zinc-900 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-zinc-800 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {capturingBugreport ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating Bugreport ZIP…
                </>
              ) : (
                <>
                  <FileArchive className="h-3.5 w-3.5" />
                  Capture Full Bugreport (.zip)
                </>
              )}
            </button>
          </div>

          {/* HWUI Render Flags Card */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    HWUI GPU Debug Flags
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Toggle <code className="font-mono">debug.hwui.overdraw</code> and{" "}
                    <code className="font-mono">debug.hwui.profile</code> live on the device.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadFlags()}
                disabled={loadingFlags || savingFlags}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingFlags ? "animate-spin" : ""}`} />
                Reload
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Debug GPU Overdraw (<code className="font-mono text-[11px]">debug.hwui.overdraw</code>)
                </label>
                <select
                  value={flags.overdraw}
                  disabled={savingFlags || loadingFlags}
                  onChange={(e) => void handleUpdateFlag(e.target.value, null)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                >
                  {OVERDRAW_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.value})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Profile GPU Rendering (<code className="font-mono text-[11px]">debug.hwui.profile</code>)
                </label>
                <select
                  value={flags.profileMode}
                  disabled={savingFlags || loadingFlags}
                  onChange={(e) => void handleUpdateFlag(null, e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                >
                  {PROFILE_GPU_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.value})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
