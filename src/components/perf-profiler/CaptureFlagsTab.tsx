import {
  Download,
  ExternalLink,
  FileArchive,
  Layers,
  Loader2,
  RefreshCw,
  Timer,
} from "lucide-react";
import type { PerfRenderFlags } from "../../lib/types";
import {
  OVERDRAW_OPTIONS,
  PROFILE_GPU_OPTIONS,
  TRACE_DURATIONS,
} from "./utils";

interface CaptureFlagsTabProps {
  traceDuration: number;
  onTraceDurationChange: (seconds: number) => void;
  capturingTrace: boolean;
  capturingBugreport: boolean;
  lastTracePath: string | null;
  flags: PerfRenderFlags;
  loadingFlags: boolean;
  savingFlags: boolean;
  onCaptureTrace: () => void;
  onCaptureBugreport: () => void;
  onLoadFlags: () => void;
  onUpdateFlag: (nextOverdraw: string | null, nextProfile: string | null) => void;
}

export function CaptureFlagsTab({
  traceDuration,
  onTraceDurationChange,
  capturingTrace,
  capturingBugreport,
  lastTracePath,
  flags,
  loadingFlags,
  savingFlags,
  onCaptureTrace,
  onCaptureBugreport,
  onLoadFlags,
  onUpdateFlag,
}: CaptureFlagsTabProps) {
  return (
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
                  onClick={() => onTraceDurationChange(sec)}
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
          onClick={onCaptureTrace}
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
          onClick={onCaptureBugreport}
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
            onClick={onLoadFlags}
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
              onChange={(e) => onUpdateFlag(e.target.value, null)}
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
              onChange={(e) => onUpdateFlag(null, e.target.value)}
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
  );
}
