import { useMemo } from "react";
import { BarChart3, Loader2 } from "lucide-react";
import type { GfxInfoSummary } from "../../lib/types";
import { formatMs, getBucketBarColor } from "./utils";

interface GfxInfoTabProps {
  selectedPkg: string | null;
  gfx: GfxInfoSummary | null;
  loadingGfx: boolean;
}

export function GfxInfoTab({ selectedPkg, gfx, loadingGfx }: GfxInfoTabProps) {
  const maxBucketCount = useMemo(() => {
    if (!gfx || gfx.histogram.length === 0) return 1;
    return Math.max(1, ...gfx.histogram.map((b) => b.count));
  }, [gfx]);

  return (
    <div className="flex flex-col gap-4">
      {!selectedPkg ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
          <BarChart3 className="h-7 w-7 text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Select a package to profile GPU rendering
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Choose an app from the package picker above to run{" "}
            <code className="font-mono">dumpsys gfxinfo</code>.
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
  );
}
