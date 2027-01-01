import { api } from "../../lib/tauri";
import { formatError, useUiStore } from "../../store/ui";
import { HARDWARE_KEYS } from "./constants";

interface HardwareKeysCardProps {
  activeSerial: string | null;
}

export function HardwareKeysCard({ activeSerial }: HardwareKeysCardProps) {
  const addToast = useUiStore((s) => s.addToast);

  const handleKeyevent = async (keycode: number, label: string) => {
    if (!activeSerial) return;
    try {
      await api.sendKeyevent(activeSerial, keycode);
      addToast({ kind: "info", title: `Sent ${label} (${keycode})` }, 1400);
    } catch (err) {
      addToast({
        kind: "error",
        title: `Key ${label} failed`,
        message: formatError(err),
      });
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        Hardware Keys
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {HARDWARE_KEYS.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.keycode}
              type="button"
              disabled={!activeSerial}
              onClick={() => void handleKeyevent(k.keycode, k.label)}
              className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-700 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:text-emerald-400"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1 text-left">{k.label}</span>
              <span className="font-mono text-[10px] text-zinc-400">
                {k.keycode}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
