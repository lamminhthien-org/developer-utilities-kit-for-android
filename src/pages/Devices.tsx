import { useState } from "react";
import { Monitor, QrCode, RefreshCw, Smartphone, Wifi, Wrench } from "lucide-react";
import { QrModal } from "../components/QrModal";
import { TroubleshootModal } from "../components/TroubleshootModal";
import { WifiConnectModal } from "../components/WifiConnectModal";
import { AvdEmulatorsTab } from "../components/devices/AvdEmulatorsTab";
import {
  CloneAvdModal,
  ConfirmAvdActionModal,
} from "../components/devices/AvdModals";
import { ConnectedDevicesTab } from "../components/devices/ConnectedDevicesTab";
import { useAvdManager } from "../components/devices/useAvdManager";
import { api } from "../lib/tauri";
import { useDevicesStore } from "../store/devices";
import { useSettingsStore } from "../store/settings";
import { formatError, useUiStore } from "../store/ui";

type DevicesTab = "connected" | "avds";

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

  const avd = useAvdManager(tab === "avds");

  const openTroubleshoot = (
    mode: "wireless" | "cable" = "wireless",
    target = "",
  ) => {
    setTroubleshootMode(mode);
    setTroubleshootTarget(target);
    setTroubleshootOpen(true);
  };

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
              onClick={() => void avd.loadAvds()}
              disabled={avd.avdsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${avd.avdsLoading ? "animate-spin" : ""}`}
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
          {avd.avds.length > 0 && (
            <span className="ml-0.5 rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
              {avd.avds.length}
            </span>
          )}
        </button>
      </div>

      {/* Connected Devices Tab */}
      {tab === "connected" && (
        <ConnectedDevicesTab
          devices={devices}
          activeSerial={activeSerial}
          scrcpySessions={scrcpySessions}
          busySerial={busySerial}
          onOpenQr={() => setQrOpen(true)}
          onOpenWifi={() => setWifiOpen(true)}
          onOpenTroubleshoot={openTroubleshoot}
          onSelect={(serial) => {
            setActiveSerial(serial);
            addToast({ kind: "info", title: `Selected ${serial}` }, 1800);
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
      )}

      {/* AVD Emulators Tab */}
      {tab === "avds" && (
        <AvdEmulatorsTab
          avds={avd.avds}
          avdsLoading={avd.avdsLoading}
          busyAvd={avd.busyAvd}
          onLaunchAvd={(name, coldBoot) => void avd.handleLaunchAvd(name, coldBoot)}
          onRequestClone={(item) => {
            avd.setCloneSource(item);
            avd.setCloneName(`${item.name}_copy`);
          }}
          onRequestConfirm={(kind, item) => avd.setConfirmAction({ kind, avd: item })}
        />
      )}

      {/* Clone AVD Modal */}
      {avd.cloneSource && (
        <CloneAvdModal
          cloneSource={avd.cloneSource}
          cloneName={avd.cloneName}
          busy={avd.busyAvd === avd.cloneSource.name}
          onChangeName={avd.setCloneName}
          onClose={() => avd.setCloneSource(null)}
          onSubmit={(e) => void avd.handleCloneSubmit(e)}
        />
      )}

      {/* Confirm Wipe / Delete Modal */}
      {avd.confirmAction && (
        <ConfirmAvdActionModal
          kind={avd.confirmAction.kind}
          avd={avd.confirmAction.avd}
          busy={avd.busyAvd === avd.confirmAction.avd.name}
          onClose={() => avd.setConfirmAction(null)}
          onConfirm={() => void avd.handleConfirmAvdAction()}
        />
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
