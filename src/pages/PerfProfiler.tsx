import { useCallback, useEffect, useState } from "react";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import {
  Activity,
  BarChart3,
  Gauge,
  RefreshCw,
  RotateCcw,
  Skull,
  Smartphone,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { CaptureFlagsTab } from "../components/perf-profiler/CaptureFlagsTab";
import { ExitInfoTab } from "../components/perf-profiler/ExitInfoTab";
import { GfxInfoTab } from "../components/perf-profiler/GfxInfoTab";
import type { PerfTab } from "../components/perf-profiler/utils";
import { api } from "../lib/tauri";
import type {
  AppExitReason,
  AppPackage,
  GfxInfoSummary,
  PerfRenderFlags,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

export function PerfProfilerPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<PerfTab>("gfx");
  const [apps, setApps] = useState<AppPackage[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<string | null>(null);
  const [includeSystem, setIncludeSystem] = useState(false);

  const [gfx, setGfx] = useState<GfxInfoSummary | null>(null);
  const [loadingGfx, setLoadingGfx] = useState(false);
  const [resettingGfx, setResettingGfx] = useState(false);

  const [exitInfos, setExitInfos] = useState<AppExitReason[]>([]);
  const [loadingExit, setLoadingExit] = useState(false);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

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

  useEffect(() => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    let cancelled = false;
    api
      .listApps(activeSerial, includeSystem)
      .then((list) => {
        if (!cancelled) setApps(list);
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({ kind: "error", title: "Failed to load apps", message: formatError(err) });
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
      addToast({ kind: "error", title: "Failed to fetch gfxinfo", message: formatError(err) });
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
        addToast({ kind: "success", title: "Frame stats reset", message: selectedPkg });
        await loadGfx();
      } else {
        addToast({ kind: "error", title: "Reset failed", message: res.message });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Reset failed", message: formatError(err) });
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
      addToast({ kind: "error", title: "Failed to fetch exit info", message: formatError(err) });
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
      addToast({ kind: "error", title: "Failed to read render flags", message: formatError(err) });
    } finally {
      setLoadingFlags(false);
    }
  }, [activeSerial, addToast]);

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
      const res = await api.capturePerfettoTrace(activeSerial, traceDuration, chosenPath);
      if (res.success) {
        setLastTracePath(chosenPath);
        addToast({ kind: "success", title: "Perfetto trace saved", message: res.message });
      } else {
        addToast({ kind: "error", title: "Perfetto capture failed", message: res.message });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Perfetto capture failed", message: formatError(err) });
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
      addToast({
        kind: res.success ? "success" : "error",
        title: res.success ? "Bugreport captured" : "Bugreport failed",
        message: res.message,
      });
    } catch (err) {
      addToast({ kind: "error", title: "Bugreport failed", message: formatError(err) });
    } finally {
      setCapturingBugreport(false);
    }
  };

  const handleUpdateFlag = async (nextOverdraw: string | null, nextProfile: string | null) => {
    if (!activeSerial) return;
    setSavingFlags(true);
    try {
      const res = await api.setPerfRenderFlags(activeSerial, nextOverdraw, nextProfile);
      if (res.success) {
        setFlags((prev) => ({
          overdraw: nextOverdraw ?? prev.overdraw,
          profileMode: nextProfile ?? prev.profileMode,
        }));
        addToast({ kind: "success", title: "Render flags updated", message: "HWUI properties applied on device." });
      } else {
        addToast({ kind: "error", title: "Failed to update flags", message: res.message });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Failed to update flags", message: formatError(err) });
    } finally {
      setSavingFlags(false);
    }
  };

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

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <input type="checkbox" checked={includeSystem} onChange={(e) => setIncludeSystem(e.target.checked)} className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500" />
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${active ? "bg-emerald-500 text-white shadow-sm" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"}`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === "gfx" && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void loadGfx()} disabled={!selectedPkg || loadingGfx} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800">
              <RefreshCw className={`h-3.5 w-3.5 ${loadingGfx ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button type="button" onClick={() => void handleResetGfx()} disabled={!selectedPkg || resettingGfx} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-400 dark:hover:bg-amber-950/50">
              <RotateCcw className={`h-3.5 w-3.5 ${resettingGfx ? "animate-spin" : ""}`} />
              Reset Stats
            </button>
          </div>
        )}

        {tab === "exit" && (
          <button type="button" onClick={() => void loadExitInfo()} disabled={loadingExit} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800">
            <RefreshCw className={`h-3.5 w-3.5 ${loadingExit ? "animate-spin" : ""}`} />
            Refresh
          </button>
        )}
      </div>

      {tab === "gfx" && <GfxInfoTab selectedPkg={selectedPkg} gfx={gfx} loadingGfx={loadingGfx} />}
      {tab === "exit" && <ExitInfoTab selectedPkg={selectedPkg} exitInfos={exitInfos} loadingExit={loadingExit} expandedRow={expandedRow} onToggleRow={setExpandedRow} />}
      {tab === "capture" && (
        <CaptureFlagsTab
          traceDuration={traceDuration}
          onTraceDurationChange={setTraceDuration}
          capturingTrace={capturingTrace}
          capturingBugreport={capturingBugreport}
          lastTracePath={lastTracePath}
          flags={flags}
          loadingFlags={loadingFlags}
          savingFlags={savingFlags}
          onCaptureTrace={() => void handleCaptureTrace()}
          onCaptureBugreport={() => void handleCaptureBugreport()}
          onLoadFlags={() => void loadFlags()}
          onUpdateFlag={(nextOverdraw, nextProfile) => void handleUpdateFlag(nextOverdraw, nextProfile)}
        />
      )}
    </div>
  );
}
