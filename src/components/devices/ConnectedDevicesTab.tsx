import { QrCode, Smartphone, Wifi, Wrench } from "lucide-react";
import type { DeviceInfo, ScrcpySession } from "../../lib/types";
import { DeviceCard } from "../DeviceCard";

interface ConnectedDevicesTabProps {
  devices: DeviceInfo[];
  activeSerial: string | null;
  scrcpySessions: ScrcpySession[];
  busySerial: string | null;
  onOpenQr: () => void;
  onOpenWifi: () => void;
  onOpenTroubleshoot: (mode: "wireless" | "cable", target?: string) => void;
  onSelect: (serial: string) => void;
  onLaunchScrcpy: (serial: string) => void;
  onDisconnect: (serial: string) => void;
  onRefresh: (serial: string) => void;
  onOpenShell: (serial: string) => void;
  onOpenLogs: (serial: string) => void;
  onOpenMonitor: (serial: string) => void;
}

export function ConnectedDevicesTab({
  devices,
  activeSerial,
  scrcpySessions,
  busySerial,
  onOpenQr,
  onOpenWifi,
  onOpenTroubleshoot,
  onSelect,
  onLaunchScrcpy,
  onDisconnect,
  onRefresh,
  onOpenShell,
  onOpenLogs,
  onOpenMonitor,
}: ConnectedDevicesTabProps) {
  if (devices.length === 0) {
    return (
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
            onClick={onOpenQr}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-600"
          >
            <QrCode className="h-3.5 w-3.5" />
            Pair via QR
          </button>
          <button
            type="button"
            onClick={onOpenWifi}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Wifi className="h-3.5 w-3.5" />
            Connect IP:Port
          </button>
          <button
            type="button"
            onClick={() => onOpenTroubleshoot("cable")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-400"
          >
            <Wrench className="h-3.5 w-3.5" />
            Troubleshoot
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {devices.map((device) => (
        <DeviceCard
          key={device.serial}
          device={device}
          isActive={device.serial === activeSerial}
          scrcpyActive={scrcpySessions.some((s) => s.serial === device.serial)}
          busy={busySerial === device.serial}
          onSelect={onSelect}
          onLaunchScrcpy={onLaunchScrcpy}
          onDisconnect={onDisconnect}
          onRefresh={onRefresh}
          onOpenShell={onOpenShell}
          onOpenLogs={onOpenLogs}
          onOpenMonitor={onOpenMonitor}
        />
      ))}
    </div>
  );
}
