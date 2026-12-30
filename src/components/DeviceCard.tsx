import {
  Activity,
  Battery,
  BatteryCharging,
  Check,
  Maximize2,
  MonitorPlay,
  Network,
  RefreshCw,
  ScrollText,
  Smartphone,
  Terminal,
  Unplug,
  Usb,
  Wifi,
} from "lucide-react";
import type { DeviceInfo } from "../lib/types";

interface DeviceCardProps {
  device: DeviceInfo;
  isActive: boolean;
  scrcpyActive: boolean;
  busy?: boolean;
  onSelect: (serial: string) => void;
  onLaunchScrcpy: (serial: string) => void;
  onDisconnect: (serial: string) => void;
  onRefresh: (serial: string) => void;
  onOpenShell?: (serial: string) => void;
  onOpenLogs?: (serial: string) => void;
  onOpenMonitor?: (serial: string) => void;
}

function getTransportBadge(transport: string) {
  switch (transport) {
    case "wifi":
      return {
        label: "Wi-Fi",
        icon: Wifi,
        className:
          "bg-sky-500/10 text-sky-700 ring-sky-500/20 dark:text-sky-400",
      };
    case "emulator":
      return {
        label: "Emulator",
        icon: MonitorPlay,
        className:
          "bg-violet-500/10 text-violet-700 ring-violet-500/20 dark:text-violet-400",
      };
    default:
      return {
        label: "USB",
        icon: Usb,
        className:
          "bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:text-emerald-400",
      };
  }
}

function getStateBadge(state: string) {
  switch (state) {
    case "device":
      return {
        label: "Connected",
        dot: "bg-emerald-500",
        className:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      };
    case "unauthorized":
      return {
        label: "Unauthorized",
        dot: "bg-amber-500",
        className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
      };
    default:
      return {
        label: state || "Offline",
        dot: "bg-red-500",
        className: "bg-red-500/10 text-red-700 dark:text-red-400",
      };
  }
}

export function DeviceCard({
  device,
  isActive,
  scrcpyActive,
  busy = false,
  onSelect,
  onLaunchScrcpy,
  onDisconnect,
  onRefresh,
  onOpenShell,
  onOpenLogs,
  onOpenMonitor,
}: DeviceCardProps) {
  const transport = getTransportBadge(device.transport);
  const TransportIcon = transport.icon;
  const stateBadge = getStateBadge(device.state);
  const isOnline = device.state === "device";
  const isWifi = device.transport === "wifi";

  const title =
    device.model ||
    device.manufacturer ||
    (isWifi ? "Wireless Android Device" : "Android Device");

  return (
    <div
      className={`group flex flex-col justify-between rounded-xl border p-4 transition-all ${
        isActive
          ? "border-emerald-500/60 bg-white shadow-sm ring-1 ring-emerald-500/20 dark:bg-zinc-900"
          : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-zinc-700"
      }`}
    >
      <div>
        {/* Top row: Icon + Title + Badges */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                isActive
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
              }`}
            >
              <Smartphone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {title}
                </h3>
                {scrcpyActive && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    LIVE
                  </span>
                )}
              </div>
              <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {device.serial}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ${transport.className}`}
            >
              <TransportIcon className="h-3 w-3" />
              {transport.label}
            </span>
          </div>
        </div>

        {/* Status & Manufacturer */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${stateBadge.className}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${stateBadge.dot}`} />
            {stateBadge.label}
          </span>

          {device.androidVersion && (
            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              Android {device.androidVersion}
              {device.sdkInt ? ` (API ${device.sdkInt})` : ""}
            </span>
          )}

          {device.manufacturer && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {device.manufacturer}
            </span>
          )}
        </div>

        {/* Telemetry grid */}
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-zinc-100 bg-zinc-50/80 p-2.5 text-[11px] dark:border-zinc-800/80 dark:bg-zinc-950/60">
          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            {device.batteryCharging ? (
              <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            ) : (
              <Battery className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            )}
            <span className="truncate font-mono">
              {device.batteryLevel !== null ? `${device.batteryLevel}%` : "—"}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <Maximize2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="truncate font-mono">
              {device.resolution ?? "—"}
              {device.density ? ` @${device.density}` : ""}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <Network className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="truncate font-mono">{device.ipAddress ?? "—"}</span>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onSelect(device.serial)}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            isActive
              ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400"
              : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          }`}
        >
          {isActive && <Check className="h-3.5 w-3.5" />}
          {isActive ? "Active" : "Select"}
        </button>

        <button
          type="button"
          onClick={() => onLaunchScrcpy(device.serial)}
          disabled={!isOnline || busy}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <MonitorPlay className="h-3.5 w-3.5" />
          scrcpy
        </button>

        <button
          type="button"
          onClick={() => onRefresh(device.serial)}
          disabled={!isOnline || busy}
          title="Refresh device telemetry"
          className="inline-flex items-center justify-center rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
        </button>

        {isWifi && (
          <button
            type="button"
            onClick={() => onDisconnect(device.serial)}
            disabled={busy}
            title="Disconnect Wi-Fi device"
            className="inline-flex items-center justify-center rounded-lg border border-red-200 p-1.5 text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            <Unplug className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quick tools: Shell / Logs / Monitor */}
      {(onOpenShell || onOpenLogs || onOpenMonitor) && (
        <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800/80">
          {onOpenShell && (
            <button
              type="button"
              onClick={() => onOpenShell(device.serial)}
              disabled={!isOnline}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] font-medium text-zinc-600 transition-colors hover:border-emerald-500/40 hover:text-emerald-600 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:text-emerald-400"
            >
              <Terminal className="h-3 w-3" />
              Shell
            </button>
          )}
          {onOpenLogs && (
            <button
              type="button"
              onClick={() => onOpenLogs(device.serial)}
              disabled={!isOnline}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] font-medium text-zinc-600 transition-colors hover:border-sky-500/40 hover:text-sky-600 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:text-sky-400"
            >
              <ScrollText className="h-3 w-3" />
              Logs
            </button>
          )}
          {onOpenMonitor && (
            <button
              type="button"
              onClick={() => onOpenMonitor(device.serial)}
              disabled={!isOnline}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] font-medium text-zinc-600 transition-colors hover:border-violet-500/40 hover:text-violet-600 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:text-violet-400"
            >
              <Activity className="h-3 w-3" />
              Monitor
            </button>
          )}
        </div>
      )}
    </div>
  );
}
