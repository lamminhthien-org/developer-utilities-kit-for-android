import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  Eraser,
  HardDrive,
  Loader2,
  MemoryStick,
  Monitor,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
  Wifi,
  Wrench,
  X,
} from "lucide-react";
import { DeviceCard } from "../components/DeviceCard";
import { QrModal } from "../components/QrModal";
import { TroubleshootModal } from "../components/TroubleshootModal";
import { WifiConnectModal } from "../components/WifiConnectModal";
import { api } from "../lib/tauri";
import type { AvdInfo } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { useSettingsStore } from "../store/settings";
import { formatError, useUiStore } from "../store/ui";

type DevicesTab = "connected" | "avds";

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

export function DevicesPage() {
  const devices = useDevicesStore((s) => s.devices);
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const loading = useDevicesStore((s) => s.loading);
  const scrcpySessions = useDevicesStore((s) => s.scrcpySessions);
  const setActiveSerial = useDevicesStore((s) => s.setActiveSerial);
  const refreshDevices = useDevicesStore((s) => s.refreshDevices);
  const refreshDeviceInfo = useDevicesStore((s) => s.refreshDeviceInfo);
  const refreshScrcpySessions = useDevicesStore((s) => s.refreshScrcpySessions);

  const scrcpyOptions = useSettingsStore((s) => s.scrcpyOptions);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<DevicesTab>("connected");
  const [qrOpen, setQrOpen] = useState(false);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);
  const [troubleshootMode, setTroubleshootMode] = useState<"wireless" | "cable">(
    "wireless",
  );
  const [troubleshootTarget, setTroubleshootTarget] = useState("");
  const [busySerial, setBusySerial] = useState<string | null>(null);

  const openTroubleshoot = (
    mode: "wireless" | "cable" = "wireless",
    target = "",
  ) => {
    setTroubleshootMode(mode);
    setTroubleshootTarget(target);
    setTroubleshootOpen(true);
  };

  // AVD state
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
    if (tab === "avds") {
      void loadAvds();
    }
  }, [tab, loadAvds]);

  const handleLaunchScrcpy = async (serial: string) => {
    setBusySerial(serial);
    try {
      const session = await api.launchScrcpy({ serial, ...scrcpyOptions });
      addToast({
        kind: "success",
        title: "scrcpy launched",
        message: `PID ${session.pid} on ${serial}`,
      });
      await refreshScrcpySessions();
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to launch scrcpy",
        message: formatError(err),
      });
    } finally {
      setBusySerial(null);
    }
  };

  const handleDisconnect = async (serial: string) => {
    setBusySerial(serial);
    try {
      const res = await api.wifiDisconnect(serial);
      if (res.success) {
        addToast({
          kind: "success",
          title: "Disconnected",
          message: res.message || serial,
        });
      } else {
        addToast({
          kind: "warning",
          title: "Disconnect notice",
          message: res.message || res.stderr,
        });
      }
      await refreshDevices(true);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Disconnect failed",
        message: formatError(err),
      });
    } finally {
      setBusySerial(null);
    }
  };

  const handleRefreshOne = async (serial: string) => {
    setBusySerial(serial);
    try {
      await refreshDeviceInfo(serial);
    } finally {
      setBusySerial(null);
    }
  };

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

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Devices
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Manage USB, Wi-Fi, and Android Virtual Device emulators in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === "connected" ? (
            <>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400"
              >
                <QrCode className="h-3.5 w-3.5" />
                Wireless QR
              </button>

              <button
                type="button"
                onClick={() => setWifiOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Wifi className="h-3.5 w-3.5" />
                Connect IP:Port
              </button>

              <button
                type="button"
                onClick={() => openTroubleshoot("wireless")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
              >
                <Wrench className="h-3.5 w-3.5" />
                Troubleshoot
              </button>

              <button
                type="button"
                onClick={() => void refreshDevices()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void loadAvds()}
              disabled={avdsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${avdsLoading ? "animate-spin" : ""}`}
              />
              Refresh AVDs
            </button>
          )}
        </div>
      </div>

      {/* Tab Toggle */}
      <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setTab("connected")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
            tab === "connected"
              ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
              : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          }`}
        >
          <Smartphone className="h-3.5 w-3.5" />
          Connected Devices
          <span className="ml-0.5 rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
            {devices.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("avds")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
            tab === "avds"
              ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
              : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          }`}
        >
          <Monitor className="h-3.5 w-3.5" />
          AVD Emulators
          {avds.length > 0 && (
            <span className="ml-0.5 rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
              {avds.length}
            </span>
          )}
        </button>
      </div>

      {/* Connected Devices Tab */}
      {tab === "connected" && (
        <>
          {devices.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
                <Smartphone className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No devices detected
              </h3>
              <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
                Connect an Android device via USB with USB debugging enabled, or pair
                wirelessly using QR code or IP:Port.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-600"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Pair via QR
                </button>
                <button
                  type="button"
                  onClick={() => setWifiOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  Connect IP:Port
                </button>
                <button
                  type="button"
                  onClick={() => openTroubleshoot("cable")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-400"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Troubleshoot
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {devices.map((device) => (
                <DeviceCard
                  key={device.serial}
                  device={device}
                  isActive={device.serial === activeSerial}
                  scrcpyActive={scrcpySessions.some((s) => s.serial === device.serial)}
                  busy={busySerial === device.serial}
                  onSelect={(serial) => {
                    setActiveSerial(serial);
                    addToast(
                      { kind: "info", title: `Selected ${serial}` },
                      1800,
                    );
                  }}
                  onLaunchScrcpy={(s) => void handleLaunchScrcpy(s)}
                  onDisconnect={(s) => void handleDisconnect(s)}
                  onRefresh={(s) => void handleRefreshOne(s)}
                  onOpenShell={(s) => {
                    setActiveSerial(s);
                    useUiStore.getState().openShellForDevice();
                  }}
                  onOpenLogs={(s) => {
                    setActiveSerial(s);
                    useUiStore.getState().openLogsForApp(null);
                  }}
                  onOpenMonitor={(s) => {
                    setActiveSerial(s);
                    useUiStore.getState().openMonitorForApp(null);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* AVD Emulators Tab */}
      {tab === "avds" && (
        <>
          {avdsLoading && avds.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white py-16 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
              Loading Android Virtual Devices…
            </div>
          ) : avds.length === 0 ? (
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
          ) : (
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
                          onClick={() => void handleLaunchAvd(avd.name, false)}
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
                          onClick={() => void handleLaunchAvd(avd.name, true)}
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
                          onClick={() => {
                            setCloneSource(avd);
                            setCloneName(`${avd.name}_copy`);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          <Copy className="h-3 w-3" />
                          Clone
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmAction({ kind: "wipe", avd })}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-50 disabled:opacity-50 dark:border-amber-900/50 dark:text-amber-400 dark:hover:bg-amber-950/40"
                        >
                          <Eraser className="h-3 w-3" />
                          Wipe
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmAction({ kind: "delete", avd })}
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
          )}
        </>
      )}

      {/* Clone AVD Modal */}
      {cloneSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCloneSubmit(e)}
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Clone AVD
              </h3>
              <button
                type="button"
                onClick={() => setCloneSource(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Create a duplicate of{" "}
              <span className="font-mono font-medium text-zinc-700 dark:text-zinc-200">
                {cloneSource.name}
              </span>
              .
            </p>
            <label className="mt-4 block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
              New AVD Name
            </label>
            <input
              type="text"
              autoFocus
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value)}
              placeholder="Pixel_8_API_35_copy"
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloneSource(null)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAvd === cloneSource.name}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {busyAvd === cloneSource.name && (
                  <Loader2 className="h-3 w-3 animate-spin" />
                )}
                Clone AVD
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Wipe / Delete Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {confirmAction.kind === "wipe"
                ? "Wipe AVD Data?"
                : "Delete AVD?"}
            </h3>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {confirmAction.kind === "wipe"
                ? `This will erase all user data and snapshots for `
                : `This will permanently remove `}
              <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                {confirmAction.avd.name}
              </span>
              . This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAvd === confirmAction.avd.name}
                onClick={() => void handleConfirmAvdAction()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
                  confirmAction.kind === "wipe"
                    ? "bg-amber-500 hover:bg-amber-600"
                    : "bg-red-500 hover:bg-red-600"
                }`}
              >
                {busyAvd === confirmAction.avd.name && (
                  <Loader2 className="h-3 w-3 animate-spin" />
                )}
                {confirmAction.kind === "wipe" ? "Wipe Data" : "Delete AVD"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <QrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onConnected={() => void refreshDevices(true)}
        onTroubleshoot={(addr) => openTroubleshoot("wireless", addr ?? "")}
      />
      <WifiConnectModal
        open={wifiOpen}
        onClose={() => setWifiOpen(false)}
        onSuccess={() => void refreshDevices(true)}
        onTroubleshoot={(addr) => openTroubleshoot("wireless", addr ?? "")}
      />
      <TroubleshootModal
        open={troubleshootOpen}
        onClose={() => setTroubleshootOpen(false)}
        initialMode={troubleshootMode}
        initialTarget={troubleshootTarget}
        onOpenQr={() => setQrOpen(true)}
        onDevicesChanged={() => void refreshDevices(true)}
      />
    </div>
  );
}
