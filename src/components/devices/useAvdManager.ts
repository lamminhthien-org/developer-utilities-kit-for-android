import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/tauri";
import type { AvdInfo } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";

export function useAvdManager(enabled: boolean) {
  const addToast = useUiStore((s) => s.addToast);

  const [avds, setAvds] = useState<AvdInfo[]>([]);
  const [avdsLoading, setAvdsLoading] = useState(false);
  const [busyAvd, setBusyAvd] = useState<string | null>(null);
  const [cloneSource, setCloneSource] = useState<AvdInfo | null>(null);
  const [cloneName, setCloneName] = useState("");
  const [confirmAction, setConfirmAction] = useState<{
    kind: "wipe" | "delete";
    avd: AvdInfo;
  } | null>(null);

  const loadAvds = useCallback(async () => {
    setAvdsLoading(true);
    try {
      const list = await api.listAvds();
      setAvds(list);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to load AVDs",
        message: formatError(err),
      });
    } finally {
      setAvdsLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (enabled) {
      void loadAvds();
    }
  }, [enabled, loadAvds]);

  const handleLaunchAvd = async (name: string, coldBoot = false) => {
    setBusyAvd(name);
    try {
      const res = await api.launchAvd(name, false, coldBoot);
      if (res.success) {
        addToast({
          kind: "success",
          title: coldBoot ? `Cold booting ${name}` : `Launching ${name}`,
          message: res.message || "Emulator started in background.",
        });
      } else {
        addToast({
          kind: "error",
          title: `Failed to launch ${name}`,
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: `Failed to launch ${name}`,
        message: formatError(err),
      });
    } finally {
      setBusyAvd(null);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSource) return;
    const trimmed = cloneName.trim();
    if (!trimmed) {
      addToast({ kind: "warning", title: "Enter a new AVD name" });
      return;
    }

    setBusyAvd(cloneSource.name);
    try {
      const created = await api.cloneAvd(cloneSource.name, trimmed);
      addToast({
        kind: "success",
        title: `Cloned ${cloneSource.name}`,
        message: `Created ${created.name}`,
      });
      setCloneSource(null);
      setCloneName("");
      await loadAvds();
    } catch (err) {
      addToast({
        kind: "error",
        title: "Clone failed",
        message: formatError(err),
      });
    } finally {
      setBusyAvd(null);
    }
  };

  const handleConfirmAvdAction = async () => {
    if (!confirmAction) return;
    const { kind, avd } = confirmAction;
    setBusyAvd(avd.name);
    try {
      const res =
        kind === "wipe"
          ? await api.wipeAvd(avd.name)
          : await api.deleteAvd(avd.name);
      if (res.success) {
        addToast({
          kind: "success",
          title: kind === "wipe" ? `Wiped ${avd.name}` : `Deleted ${avd.name}`,
          message: res.message || undefined,
        });
        await loadAvds();
      } else {
        addToast({
          kind: "error",
          title: `${kind === "wipe" ? "Wipe" : "Delete"} failed`,
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: `${kind === "wipe" ? "Wipe" : "Delete"} failed`,
        message: formatError(err),
      });
    } finally {
      setBusyAvd(null);
      setConfirmAction(null);
    }
  };

  return {
    avds,
    avdsLoading,
    busyAvd,
    cloneSource,
    cloneName,
    confirmAction,
    setCloneSource,
    setCloneName,
    setConfirmAction,
    loadAvds,
    handleLaunchAvd,
    handleCloneSubmit,
    handleConfirmAvdAction,
  };
}
