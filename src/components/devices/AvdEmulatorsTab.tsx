import {
  Copy,
  Eraser,
  HardDrive,
  Loader2,
  MemoryStick,
  Monitor,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { AvdInfo } from "../../lib/types";

function formatBytes(bytes: number | null): string {
  if (bytes === null || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[idx]}`;
}

interface AvdEmulatorsTabProps {
  avds: AvdInfo[];
  avdsLoading: boolean;
  busyAvd: string | null;
  onLaunchAvd: (name: string, coldBoot?: boolean) => void;
  onRequestClone: (avd: AvdInfo) => void;
  onRequestConfirm: (kind: "wipe" | "delete", avd: AvdInfo) => void;
}

export function AvdEmulatorsTab({
  avds,
  avdsLoading,
  busyAvd,
  onLaunchAvd,
  onRequestClone,
  onRequestConfirm,
}: AvdEmulatorsTabProps) {
  if (avdsLoading && avds.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white py-16 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
        Loading Android Virtual Devices…
      </div>
    );
  }

  if (avds.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
          <Monitor className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          No AVD emulators found
        </h3>
        <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
          Create an Android Virtual Device in Android Studio or via{" "}
          <code className="font-mono">avdmanager</code>, then refresh.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {avds.map((avd) => {
        const busy = busyAvd === avd.name;
        return (
          <div
            key={avd.name}
            className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/80 dark:hover:border-zinc-700"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {avd.displayName || avd.name}
                </h3>
                <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  {avd.name}
                </p>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Monitor className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-3 space-y-1.5 rounded-xl bg-zinc-50 p-3 text-[11px] text-zinc-600 dark:bg-zinc-950/60 dark:text-zinc-400">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400 dark:text-zinc-500">Target</span>
                <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                  {avd.target || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400 dark:text-zinc-500">Device</span>
                <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                  {avd.deviceName || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-zinc-400 dark:text-zinc-500">
                  <MemoryStick className="h-3 w-3" />
                  RAM
                </span>
                <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                  {avd.ramMb !== null ? `${avd.ramMb} MB` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-zinc-400 dark:text-zinc-500">
                  <HardDrive className="h-3 w-3" />
                  Disk
                </span>
                <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                  {formatBytes(avd.diskSizeBytes)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onLaunchAvd(avd.name, false)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-emerald-600 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  Launch
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onLaunchAvd(avd.name, true)}
                  title="Fresh boot without loading snapshot (-no-snapshot-load)"
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
                >
                  {busy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3 w-3" />
                  )}
                  Fresh Boot
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRequestClone(avd)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <Copy className="h-3 w-3" />
                  Clone
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRequestConfirm("wipe", avd)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-50 disabled:opacity-50 dark:border-amber-900/50 dark:text-amber-400 dark:hover:bg-amber-950/40"
                >
                  <Eraser className="h-3 w-3" />
                  Wipe
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRequestConfirm("delete", avd)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
