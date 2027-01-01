import {
  Loader2,
  Moon,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  StepForward,
} from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppPackage, DozeStatus } from "../../lib/types";
import { BUCKET_BADGE, STANDBY_BUCKETS, dozeBadgeClass } from "./constants";

export interface DozeStandbyCardProps {
  doze: DozeStatus | null;
  apps: AppPackage[];
  selectedPkg: string | null;
  standbyBucket: string | null;
  targetBucket: string;
  disabled: boolean;
  busyKey: string | null;
  onSelectedPkgChange: (pkg: string | null) => void;
  onTargetBucketChange: (bucket: string) => void;
  onDozeAction: (
    action: "force_idle" | "step" | "unforce",
    label: string,
  ) => void;
  onWhitelist: (add: boolean) => void;
  onSetBucket: (bucket: string) => void;
}

export function DozeStandbyCard({
  doze,
  apps,
  selectedPkg,
  standbyBucket,
  targetBucket,
  disabled,
  busyKey,
  onSelectedPkgChange,
  onTargetBucketChange,
  onDozeAction,
  onWhitelist,
  onSetBucket,
}: DozeStandbyCardProps) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center gap-2">
        <Moon className="h-4 w-4 text-emerald-500" />
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Doze Mode &amp; App Standby
        </h2>
      </div>

      {/* Live Doze states */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Deep Doze
          </p>
          <span
            className={`mt-1 inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ring-1 ${dozeBadgeClass(
              doze?.deepState ?? "UNKNOWN",
            )}`}
          >
            {doze?.deepState ?? "UNKNOWN"}
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Light Doze
          </p>
          <span
            className={`mt-1 inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ring-1 ${dozeBadgeClass(
              doze?.lightState ?? "UNKNOWN",
            )}`}
          >
            {doze?.lightState ?? "UNKNOWN"}
          </span>
        </div>
      </div>

      {/* Doze action buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={disabled || busyKey !== null}
          onClick={() => onDozeAction("force_idle", "Force Idle")}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {busyKey === "doze-force_idle" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
          Force Idle
        </button>
        <button
          type="button"
          disabled={disabled || busyKey !== null}
          onClick={() => onDozeAction("step", "Step")}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {busyKey === "doze-step" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <StepForward className="h-3.5 w-3.5" />
          )}
          Step
        </button>
        <button
          type="button"
          disabled={disabled || busyKey !== null}
          onClick={() => onDozeAction("unforce", "Unforce")}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {busyKey === "doze-unforce" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RotateCcw className="h-3.5 w-3.5" />
          )}
          Unforce
        </button>
      </div>

      {/* App Standby sub-panel */}
      <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            App Standby &amp; Whitelist
          </span>
          {selectedPkg && standbyBucket && (
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ring-1 ${
                BUCKET_BADGE[standbyBucket] ?? BUCKET_BADGE.never
              }`}
            >
              {standbyBucket}
            </span>
          )}
        </div>

        <AppSelector
          apps={apps}
          value={selectedPkg}
          onChange={onSelectedPkgChange}
          disabled={disabled}
          allLabel="Select an app…"
          placeholder="Search package name…"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || !selectedPkg || busyKey !== null}
            onClick={() => onWhitelist(true)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-300"
          >
            {busyKey === "whitelist-add" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            Whitelist
          </button>
          <button
            type="button"
            disabled={disabled || !selectedPkg || busyKey !== null}
            onClick={() => onWhitelist(false)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {busyKey === "whitelist-remove" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5" />
            )}
            Remove
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={targetBucket}
            disabled={disabled || !selectedPkg || busyKey !== null}
            onChange={(e) => onTargetBucketChange(e.target.value)}
            className="flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {STANDBY_BUCKETS.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label} ({b.value})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={disabled || !selectedPkg || busyKey !== null}
            onClick={() => onSetBucket(targetBucket)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            {busyKey === "standby-bucket" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            Set Bucket
          </button>
        </div>
      </div>
    </section>
  );
}
