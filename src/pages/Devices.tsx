import { useState } from "react";
import { QrCode, RefreshCw, Smartphone, Wifi } from "lucide-react";
import { DeviceCard } from "../components/DeviceCard";
import { QrModal } from "../components/QrModal";
import { WifiConnectModal } from "../components/WifiConnectModal";
import { api } from "../lib/tauri";
import { useDevicesStore } from "../store/devices";
import { useSettingsStore } from "../store/settings";
import { formatError, useUiStore } from "../store/ui";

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

  const [qrOpen, setQrOpen] = useState(false);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [busySerial, setBusySerial] = useState<string | null>(null);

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

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Devices
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Manage USB, Wi-Fi, and emulator devices in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => void refreshDevices()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Device Grid or Empty State */}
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
            />
          ))}
        </div>
      )}

      {/* Modals */}
      <QrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onConnected={() => void refreshDevices(true)}
      />
      <WifiConnectModal
        open={wifiOpen}
        onClose={() => setWifiOpen(false)}
        onSuccess={() => void refreshDevices(true)}
      />
    </div>
  );
}
