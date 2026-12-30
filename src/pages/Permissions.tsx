import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type {
  AppOpEntry,
  AppPackage,
  AppPermissionsSnapshot,
  PermissionEntry,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type TabKey = "permissions" | "appops";
type PermFilter = "all" | "runtime" | "granted" | "denied";

const APP_OP_MODES = ["allow", "ignore", "deny", "default", "foreground"] as const;
type AppOpMode = (typeof APP_OP_MODES)[number];

const MODE_BADGE: Record<string, string> = {
  allow: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  foreground: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  ignore: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  deny: "bg-red-500/15 text-red-700 dark:text-red-400",
  default: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

interface QaPreset {
  label: string;
  op: string;
  mode: AppOpMode;
  description: string;
}

const QA_PRESETS: QaPreset[] = [
  {
    label: "Deny Bg Location",
    op: "ACCESS_BACKGROUND_LOCATION",
    mode: "deny",
    description: "Deny background location access",
  },
  {
    label: "Allow Overlay",
    op: "SYSTEM_ALERT_WINDOW",
    mode: "allow",
    description: "Allow draw over other apps",
  },
  {
    label: "Allow Mock Location",
    op: "MOCK_LOCATION",
    mode: "allow",
    description: "Allow app to provide mock GPS locations",
  },
  {
    label: "Deny Notifications",
    op: "POST_NOTIFICATIONS",
    mode: "deny",
    description: "Block posting notifications",
  },
  {
    label: "Allow Background",
    op: "RUN_IN_BACKGROUND",
    mode: "allow",
    description: "Allow unrestricted background execution",
  },
];

export function PermissionsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);
  const targetPackage = useUiStore((s) => s.targetPackage);

  const [apps, setApps] = useState<AppPackage[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [includeSystem, setIncludeSystem] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState<string | null>(targetPackage);

  const [snapshot, setSnapshot] = useState<AppPermissionsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [tab, setTab] = useState<TabKey>("permissions");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PermFilter>("all");

  // Manual AppOp entry form
  const [customOp, setCustomOp] = useState("");
  const [customMode, setCustomMode] = useState<AppOpMode>("allow");

  const loadApps = useCallback(async () => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    setAppsLoading(true);
    try {
      const list = await api.listApps(activeSerial, includeSystem);
      setApps(list);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to list apps",
        message: formatError(err),
      });
    } finally {
      setAppsLoading(false);
    }
  }, [activeSerial, includeSystem, addToast]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  const loadPermissions = useCallback(
    async (pkg: string | null) => {
      if (!activeSerial || !pkg) {
        setSnapshot(null);
        return;
      }
      setLoading(true);
      try {
        const data = await api.getAppPermissions(activeSerial, pkg);
        setSnapshot(data);
      } catch (err) {
        addToast({
          kind: "error",
          title: "Failed to load permissions",
          message: formatError(err),
        });
      } finally {
        setLoading(false);
      }
    },
    [activeSerial, addToast],
  );

  useEffect(() => {
    void loadPermissions(selectedPkg);
  }, [selectedPkg, loadPermissions]);

  const permissions = snapshot?.permissions ?? [];
  const appOps = snapshot?.appOps ?? [];

  const grantedCount = useMemo(
    () => permissions.filter((p) => p.granted).length,
    [permissions],
  );
  const deniedCount = useMemo(
    () => permissions.filter((p) => !p.granted).length,
    [permissions],
  );

  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return permissions.filter((p) => {
      if (filter === "runtime" && p.kind !== "runtime") return false;
      if (filter === "granted" && !p.granted) return false;
      if (filter === "denied" && p.granted) return false;
      if (q) {
        const hay = `${p.name} ${p.shortName} ${p.flags} ${p.kind}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [permissions, filter, search]);

  const filteredAppOps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return appOps;
    return appOps.filter((o) =>
      `${o.op} ${o.mode} ${o.raw}`.toLowerCase().includes(q),
    );
  }, [appOps, search]);

  const handleTogglePermission = async (perm: PermissionEntry) => {
    if (!activeSerial || !selectedPkg || perm.kind !== "runtime") return;
    const nextGrant = !perm.granted;
    const key = `perm:${perm.name}`;
    setBusyKey(key);
    try {
      const res = await api.setRuntimePermission(
        activeSerial,
        selectedPkg,
        perm.name,
        nextGrant,
      );
      if (!res.success) {
        addToast({
          kind: "error",
          title: `Failed to ${nextGrant ? "grant" : "revoke"} permission`,
          message: res.message,
        });
        return;
      }
      addToast({
        kind: "success",
        title: nextGrant ? "Permission granted" : "Permission revoked",
        message: perm.shortName,
      });
      await loadPermissions(selectedPkg);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Permission update failed",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetPermissions = async () => {
    if (!activeSerial || !selectedPkg) return;
    setBusyKey("reset-perms");
    try {
      const res = await api.resetAppPermissions(activeSerial, selectedPkg);
      if (!res.success) {
        addToast({
          kind: "error",
          title: "Failed to reset permissions",
          message: res.message,
        });
        return;
      }
      addToast({
        kind: "success",
        title: "Permissions reset",
        message: selectedPkg,
      });
      await loadPermissions(selectedPkg);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Reset permissions failed",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetAppOp = async (op: string, mode: string) => {
    if (!activeSerial || !selectedPkg) return;
    const cleanOp = op.trim();
    if (!cleanOp) return;
    const key = `op:${cleanOp}`;
    setBusyKey(key);
    try {
      const res = await api.setAppOp(activeSerial, selectedPkg, cleanOp, mode);
      if (!res.success) {
        addToast({
          kind: "error",
          title: "Failed to update AppOp",
          message: res.message,
        });
        return;
      }
      addToast({
        kind: "success",
        title: "AppOp updated",
        message: `${cleanOp} → ${mode}`,
      });
      await loadPermissions(selectedPkg);
    } catch (err) {
      addToast({
        kind: "error",
        title: "AppOp update failed",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddCustomAppOp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customOp.trim()) return;
    await handleSetAppOp(customOp.trim().toUpperCase(), customMode);
    setCustomOp("");
  };

  const handleResetAppOps = async () => {
    if (!activeSerial || !selectedPkg) return;
    setBusyKey("reset-ops");
    try {
      const res = await api.resetAppOps(activeSerial, selectedPkg);
      if (!res.success) {
        addToast({
          kind: "error",
          title: "Failed to reset AppOps",
          message: res.message,
        });
        return;
      }
      addToast({
        kind: "success",
        title: "AppOps reset",
        message: selectedPkg,
      });
      await loadPermissions(selectedPkg);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Reset AppOps failed",
        message: formatError(err),
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!activeSerial) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-900 dark:text-zinc-600">
          <Shield className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          No active device selected
        </h2>
        <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
          Connect or select an Android device to inspect and manage runtime permissions and AppOps.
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
            onClick={() => void handleResetPermissions()}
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
            onClick={() => void handleResetAppOps()}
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
            onChange={setSelectedPkg}
            disabled={appsLoading}
            allLabel="Select a package…"
            placeholder="Search installed packages…"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <input
            type="checkbox"
            checked={includeSystem}
            onChange={(e) => setIncludeSystem(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
          />
          System apps
        </label>

        <button
          type="button"
          onClick={() => void loadPermissions(selectedPkg)}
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
            {appOps.length} AppOps
          </span>
        </div>
      </div>

      {/* Tabs + Search + Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setTab("permissions")}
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
            onClick={() => setTab("appops")}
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
            onChange={(e) => setSearch(e.target.value)}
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
              onClick={() => setSearch("")}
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
                onClick={() => setFilter(f)}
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

      {/* Main Content */}
      {!selectedPkg ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/50 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
          <Shield className="mb-2 h-7 w-7 text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Select a package to inspect
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Choose an app from the dropdown above to view its permissions and AppOps.
          </p>
        </div>
      ) : tab === "permissions" ? (
        <div className="flex min-h-[280px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>
              {filteredPermissions.length} permission
              {filteredPermissions.length === 1 ? "" : "s"}
            </span>
            <span className="font-mono text-[10px]">{selectedPkg}</span>
          </div>
          <div className="flex-1 overflow-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {loading && permissions.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading permissions…
              </div>
            ) : filteredPermissions.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                <ShieldOff className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                <p>No permissions match the current filter.</p>
              </div>
            ) : (
              filteredPermissions.map((perm) => {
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
                          onClick={() => void handleTogglePermission(perm)}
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
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {/* Quick QA Presets */}
          <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              Quick QA Presets
            </div>
            <div className="flex flex-wrap gap-2">
              {QA_PRESETS.map((preset) => {
                const isBusy = busyKey === `op:${preset.op}`;
                return (
                  <button
                    key={`${preset.op}:${preset.mode}`}
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleSetAppOp(preset.op, preset.mode)}
                    title={`${preset.description} (${preset.op} → ${preset.mode})`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:text-emerald-300"
                  >
                    {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{preset.label}</span>
                    <span
                      className={`rounded px-1 py-0.5 text-[10px] font-semibold uppercase ${
                        MODE_BADGE[preset.mode] ?? MODE_BADGE.default
                      }`}
                    >
                      {preset.mode}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom / New AppOp Form */}
          <form
            onSubmit={(e) => void handleAddCustomAppOp(e)}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
          >
            <input
              type="text"
              value={customOp}
              onChange={(e) => setCustomOp(e.target.value)}
              placeholder="Custom AppOp name (e.g. SYSTEM_ALERT_WINDOW)"
              className="min-w-[220px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              value={customMode}
              onChange={(e) => setCustomMode(e.target.value as AppOpMode)}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              {APP_OP_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!customOp.trim() || busyKey !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Set AppOp
            </button>
          </form>

          {/* AppOps List */}
          <div className="flex min-h-[260px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>
                {filteredAppOps.length} AppOp{filteredAppOps.length === 1 ? "" : "s"}
              </span>
              <span className="font-mono text-[10px]">{selectedPkg}</span>
            </div>
            <div className="flex-1 overflow-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && appOps.length === 0 ? (
                <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading AppOps…
                </div>
              ) : filteredAppOps.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                  <SlidersHorizontal className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                  <p>No AppOps entries returned for this package.</p>
                  <p className="mt-1">Use the presets or custom AppOp form above to set one.</p>
                </div>
              ) : (
                filteredAppOps.map((entry: AppOpEntry) => {
                  const isBusy = busyKey === `op:${entry.op}`;
                  return (
                    <div
                      key={entry.op}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                            {entry.op}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              MODE_BADGE[entry.mode] ?? MODE_BADGE.default
                            }`}
                          >
                            {entry.mode}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                          {entry.time && <span>last: {entry.time}</span>}
                          {entry.rejectTime && (
                            <span className="text-red-500">rejected: {entry.rejectTime}</span>
                          )}
                          {!entry.time && !entry.rejectTime && (
                            <span className="truncate">{entry.raw}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isBusy && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                        )}
                        <select
                          value={entry.mode}
                          disabled={busyKey !== null}
                          onChange={(e) =>
                            void handleSetAppOp(entry.op, e.target.value)
                          }
                          aria-label={`Mode for ${entry.op}`}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                        >
                          {APP_OP_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
