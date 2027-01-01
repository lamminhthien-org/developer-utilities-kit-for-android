import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Shield } from "lucide-react";
import { AppOpsPanel } from "../components/permissions/AppOpsPanel";
import type {
  AppOpMode,
  PermFilter,
  TabKey,
} from "../components/permissions/constants";
import { PermissionsPanel } from "../components/permissions/PermissionsPanel";
import { PermissionsToolbar } from "../components/permissions/PermissionsToolbar";
import { api } from "../lib/tauri";
import type {
  AppPackage,
  AppPermissionsSnapshot,
  PermissionEntry,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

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

  const handleAddCustomAppOp = async (e: FormEvent) => {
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
      <PermissionsToolbar
        apps={apps}
        appsLoading={appsLoading}
        includeSystem={includeSystem}
        onIncludeSystemChange={setIncludeSystem}
        selectedPkg={selectedPkg}
        onSelectPkg={setSelectedPkg}
        loading={loading}
        busyKey={busyKey}
        onRefresh={() => void loadPermissions(selectedPkg)}
        onResetPermissions={() => void handleResetPermissions()}
        onResetAppOps={() => void handleResetAppOps()}
        grantedCount={grantedCount}
        deniedCount={deniedCount}
        appOpsCount={appOps.length}
        tab={tab}
        onTabChange={setTab}
        search={search}
        onSearchChange={setSearch}
        filter={filter}
        onFilterChange={setFilter}
      />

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
        <PermissionsPanel
          selectedPkg={selectedPkg}
          permissions={filteredPermissions}
          totalCount={permissions.length}
          loading={loading}
          busyKey={busyKey}
          onTogglePermission={(perm) => void handleTogglePermission(perm)}
        />
      ) : (
        <AppOpsPanel
          selectedPkg={selectedPkg}
          appOps={filteredAppOps}
          totalCount={appOps.length}
          loading={loading}
          busyKey={busyKey}
          customOp={customOp}
          onCustomOpChange={setCustomOp}
          customMode={customMode}
          onCustomModeChange={setCustomMode}
          onAddCustomAppOp={(e) => void handleAddCustomAppOp(e)}
          onSetAppOp={(op, mode) => void handleSetAppOp(op, mode)}
        />
      )}
    </div>
  );
}
