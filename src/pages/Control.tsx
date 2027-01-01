import { DisplayControlCard } from "../components/control/DisplayControlCard";
import { HardwareKeysCard } from "../components/control/HardwareKeysCard";
import { MediaQuickShellCard } from "../components/control/MediaQuickShellCard";
import { ScrcpyLauncherCard } from "../components/control/ScrcpyLauncherCard";
import { useDevicesStore } from "../store/devices";

export function ControlPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Control Center
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? `Targeting ${activeSerial}`
              : "Select an active device in the sidebar to control."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left 2 cols: scrcpy Launcher & Media/Quick Shell */}
        <div className="space-y-5 lg:col-span-2">
          <ScrcpyLauncherCard activeSerial={activeSerial} />
          <MediaQuickShellCard activeSerial={activeSerial} />
        </div>

        {/* Right col: Display & Hardware Keys */}
        <div className="space-y-5">
          <DisplayControlCard activeSerial={activeSerial} />
          <HardwareKeysCard activeSerial={activeSerial} />
        </div>
      </div>
    </div>
  );
}
