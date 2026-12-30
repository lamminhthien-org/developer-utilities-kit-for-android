import {
  Activity,
  BatteryCharging,
  ChevronDown,
  Cpu,
  FolderOpen,
  Gamepad2,
  Gauge,
  Globe,
  History,
  Layers,
  Link2,
  Moon,
  Package,
  Radio,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Sun,
  TabletSmartphone,
  Terminal,
  Wrench,
  Workflow,
} from "lucide-react";
import type { AppPage } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { useUiStore } from "../store/ui";

interface NavItem {
  id: AppPage;
  label: string;
  icon: typeof Smartphone;
  hidden?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: "setup", label: "Setup", icon: Wrench },
  { id: "devices", label: "Devices", icon: Smartphone },
  { id: "control", label: "Control", icon: Gamepad2 },
  { id: "screen-sim", label: "Screen Sim", icon: TabletSmartphone },
  { id: "apps", label: "Apps", icon: Package },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
  { id: "ui-inspector", label: "UI Inspector", icon: Layers },
  { id: "intent-tester", label: "Intents", icon: Link2 },
  { id: "files", label: "File Explorer", icon: FolderOpen },
  { id: "monitor", label: "Monitor", icon: Activity },
  { id: "perf-profiler", label: "Perf & Exit", icon: Gauge },
  { id: "power-dev", label: "Power & Dev", icon: BatteryCharging },
  { id: "shell-logs", label: "Shell & Logs", icon: ScrollText },
  { id: "event-log", label: "Event Log", icon: History },
  { id: "network-gps", label: "Network & GPS", icon: Globe },
  { id: "network-capture", label: "Net Capture", icon: Radio, hidden: true },
  { id: "rn-debug", label: "RN Debug", icon: Terminal },
  { id: "macros", label: "Macros", icon: Workflow },
];

export function Sidebar() {
  const page = useUiStore((s) => s.page);
  const setPage = useUiStore((s) => s.setPage);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  const devices = useDevicesStore((s) => s.devices);
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const setActiveSerial = useDevicesStore((s) => s.setActiveSerial);
  const envStatus = useDevicesStore((s) => s.envStatus);
  const scrcpySessions = useDevicesStore((s) => s.scrcpySessions);

  const onlineDevices = devices.filter((d) => d.state === "device");
  const activeDevice =
    devices.find((d) => d.serial === activeSerial) ?? null;

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-zinc-950">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/30 dark:text-emerald-400">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-xs font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-100">
              Developer Utilities Kit for Android
            </h1>
            <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              ADB Toolkit
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Active device pill selector */}
      <div className="px-3 pb-3">
        <label className="mb-1.5 block px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
          Active Device
        </label>
        <div className="relative">
          <span
            className={`pointer-events-none absolute left-2.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full ${
              activeDevice?.state === "device"
                ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]"
                : activeDevice
                  ? "bg-amber-500"
                  : "bg-zinc-400 dark:bg-zinc-600"
            }`}
          />
          <select
            value={activeSerial ?? ""}
            onChange={(e) => setActiveSerial(e.target.value || null)}
            disabled={devices.length === 0}
            className="w-full appearance-none rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-6 pr-7 text-xs font-medium text-zinc-800 outline-none transition-colors focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-200"
          >
            {devices.length === 0 ? (
              <option value="">No devices connected</option>
            ) : (
              devices.map((d) => (
                <option key={d.serial} value={d.serial}>
                  {d.model ? `${d.model} (${d.serial})` : d.serial}
                  {d.state !== "device" ? ` [${d.state}]` : ""}
                </option>
              ))
            )}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
        {NAV_ITEMS.filter((item) => !item.hidden).map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          const showSetupWarn =
            item.id === "setup" && envStatus !== null && !envStatus.ready;
          const showDeviceBadge = item.id === "devices" && onlineDevices.length > 0;
          const showControlBadge = item.id === "control" && scrcpySessions.length > 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-all ${
                active
                  ? "bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-400"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-zinc-400 group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300"
                }`}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {showSetupWarn && (
                <span className="h-2 w-2 rounded-full bg-amber-500" title="Missing tools" />
              )}
              {showDeviceBadge && (
                <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {onlineDevices.length}
                </span>
              )}
              {showControlBadge && (
                <span className="rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {scrcpySessions.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer status bar */}
      <div className="border-t border-zinc-200 px-4 py-3 dark:border-zinc-800/80">
        <div className="flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                onlineDevices.length > 0
                  ? "animate-pulse bg-emerald-500"
                  : "bg-zinc-400 dark:bg-zinc-600"
              }`}
            />
            <span className="text-zinc-600 dark:text-zinc-400">
              {onlineDevices.length > 0
                ? `${onlineDevices.length} online`
                : "Idle"}
            </span>
          </div>
          <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
            {envStatus?.ready ? "ADB Ready" : envStatus ? "Setup req." : "Checking…"}
          </span>
        </div>
      </div>
    </aside>
  );
}
