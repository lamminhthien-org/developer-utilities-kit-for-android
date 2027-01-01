import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  X,
  XCircle,
} from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppPackage } from "../../lib/types";
import type { PermFilter, TabKey } from "./constants";

interface PermissionsToolbarProps {
  apps: AppPackage[];
  appsLoading: boolean;
  includeSystem: boolean;
  onIncludeSystemChange: (checked: boolean) => void;
  selectedPkg: string | null;
  onSelectPkg: (pkg: string | null) => void;
  loading: boolean;
  busyKey: string | null;
  onRefresh: () => void;
  onResetPermissions: () => void;
  onResetAppOps: () => void;
  grantedCount: number;
  deniedCount: number;
  appOpsCount: number;
  tab: TabKey;
  onTabChange: (tab: TabKey) => void;
  search: string;
  onSearchChange: (value: string) => void;
  filter: PermFilter;
  onFilterChange: (filter: PermFilter) => void;
}

export function PermissionsToolbar({
  apps,
  appsLoading,
  includeSystem,
  onIncludeSystemChange,
  selectedPkg,
  onSelectPkg,
  loading,
  busyKey,
  onRefresh,
  onResetPermissions,
  onResetAppOps,
  grantedCount,
  deniedCount,
  appOpsCount,
  tab,
  onTabChange,
  search,
  onSearchChange,
  filter,
  onFilterChange,
}: PermissionsToolbarProps) {
  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Shield className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Permissions &amp; AppOps Manager
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Grant, revoke, or reset runtime permissions and tweak granular AppOps modes per package.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetPermissions}
            disabled={!selectedPkg || busyKey !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {busyKey === "reset-perms" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Reset All Permissions
          </button>

          <button
            type="button"
            onClick={onResetAppOps}
            disabled={!selectedPkg || busyKey !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            {busyKey === "reset-ops" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Reset All AppOps
          </button>
        </div>
      </div>

      {/* Package Picker & Quick Stats Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="min-w-[260px] flex-1">
          <AppSelector
            apps={apps}
            value={selectedPkg}
            onChange={onSelectPkg}
            disabled={appsLoading}
            allLabel="Select a package…"
            placeholder="Search installed packages…"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={includeSystem}
            onChange={(e) => onIncludeSystemChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
          />
          System apps
        </label>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || !selectedPkg}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>

        {/* Quick stats */}
        <div className="flex items-center gap-2 border-l border-zinc-200 pl-3 text-[11px] dark:border-zinc-800">
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            {grantedCount} Granted
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 px-2 py-1 font-medium text-red-700 dark:text-red-400">
            <XCircle className="h-3 w-3" />
            {deniedCount} Denied
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            <SlidersHorizontal className="h-3 w-3" />
            {appOpsCount} AppOps
          </span>
        </div>
      </div>

      {/* Tabs + Search + Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onTabChange("permissions")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              tab === "permissions"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Runtime &amp; Install Permissions
          </button>
          <button
            type="button"
            onClick={() => onTabChange("appops")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              tab === "appops"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            AppOps (Granular)
          </button>
        </div>

        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              tab === "permissions"
                ? "Search permission name or flags…"
                : "Search AppOp name or mode…"
            }
            className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-7 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {tab === "permissions" && (
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            {(["all", "runtime", "granted", "denied"] as PermFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onFilterChange(f)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                  filter === f
                    ? "bg-emerald-500 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
