import { ScrollText, Terminal } from "lucide-react";
import { LogcatPanel } from "../components/shell-logs/LogcatPanel";
import { ShellPanel } from "../components/shell-logs/ShellPanel";
import { useLogcat } from "../components/shell-logs/useLogcat";
import { useShellSession } from "../components/shell-logs/useShellSession";
import { useDevicesStore } from "../store/devices";
import { useUiStore } from "../store/ui";

export function ShellLogsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const devices = useDevicesStore((s) => s.devices);
  const setActiveSerial = useDevicesStore((s) => s.setActiveSerial);

  const tab = useUiStore((s) => s.shellLogsTab);
  const setTab = useUiStore((s) => s.setShellLogsTab);
  const targetPackage = useUiStore((s) => s.targetPackage);
  const setTargetPackage = useUiStore((s) => s.setTargetPackage);

  const shell = useShellSession(activeSerial);
  const logcat = useLogcat({ activeSerial, tab, targetPackage });

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-4 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            <Terminal className="h-5 w-5 text-emerald-500" />
            Shell & Logcat
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Interactive per-device ADB shell, live logcat streaming, and crash log inspection.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setTab("shell")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "shell"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Shell
          </button>
          <button
            type="button"
            onClick={() => setTab("logcat")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "logcat"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            Logcat & Crashes
            {logcat.crashCount > 0 && (
              <span className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {logcat.crashCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Per-device quick tab strip */}
      {devices.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {devices.map((d) => {
            const active = d.serial === activeSerial;
            return (
              <button
                key={d.serial}
                type="button"
                onClick={() => setActiveSerial(d.serial)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    d.state === "device" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                <span>{d.model ?? d.serial}</span>
                <span className="font-mono text-[10px] opacity-70">{d.serial}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === "shell" ? (
        <ShellPanel activeSerial={activeSerial} shell={shell} />
      ) : (
        <LogcatPanel
          activeSerial={activeSerial}
          targetPackage={targetPackage}
          setTargetPackage={setTargetPackage}
          logcat={logcat}
        />
      )}
    </div>
  );
}
