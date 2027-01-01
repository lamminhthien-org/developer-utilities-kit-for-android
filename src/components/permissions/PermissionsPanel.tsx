import {
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  ShieldOff,
  XCircle,
} from "lucide-react";
import type { PermissionEntry } from "../../lib/types";

interface PermissionsPanelProps {
  selectedPkg: string;
  permissions: PermissionEntry[];
  totalCount: number;
  loading: boolean;
  busyKey: string | null;
  onTogglePermission: (perm: PermissionEntry) => void;
}

export function PermissionsPanel({
  selectedPkg,
  permissions,
  totalCount,
  loading,
  busyKey,
  onTogglePermission,
}: PermissionsPanelProps) {
  return (
    <div className="flex min-h-[280px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span>
          {permissions.length} permission
          {permissions.length === 1 ? "" : "s"}
        </span>
        <span className="font-mono text-[10px]">{selectedPkg}</span>
      </div>
      <div className="flex-1 overflow-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
        {loading && totalCount === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading permissions…
          </div>
        ) : permissions.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
            <ShieldOff className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
            <p>No permissions match the current filter.</p>
          </div>
        ) : (
          permissions.map((perm) => {
            const isBusy = busyKey === `perm:${perm.name}`;
            const isRuntime = perm.kind === "runtime";
            return (
              <div
                key={`${perm.kind}:${perm.name}`}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {perm.granted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
                    )}
                    <span className="truncate font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                      {perm.shortName}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        isRuntime
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                      }`}
                    >
                      {perm.kind}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    {perm.name}
                  </p>
                  {perm.flags && (
                    <p className="mt-0.5 truncate font-mono text-[10px] text-amber-600 dark:text-amber-400">
                      flags: {perm.flags}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  {isRuntime ? (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => onTogglePermission(perm)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                        perm.granted
                          ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-950/60"
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : perm.granted ? (
                        <ShieldOff className="h-3 w-3" />
                      ) : (
                        <ShieldCheck className="h-3 w-3" />
                      )}
                      {perm.granted ? "Revoke" : "Grant"}
                    </button>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                        perm.granted
                          ? "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                          : "bg-red-500/10 text-red-600 dark:text-red-400"
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      {perm.granted ? "Granted (install)" : "Denied (install)"}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
