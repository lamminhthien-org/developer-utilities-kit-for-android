import { useCallback, useEffect, useState } from "react";
import { Monitor, RefreshCw, RotateCcw } from "lucide-react";
import { api } from "../../lib/tauri";
import type { DisplayInfo } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import { RESOLUTION_PRESETS } from "./constants";

interface DisplayControlCardProps {
  activeSerial: string | null;
}

export function DisplayControlCard({ activeSerial }: DisplayControlCardProps) {
  const addToast = useUiStore((s) => s.addToast);

  const [displayInfo, setDisplayInfo] = useState<DisplayInfo | null>(null);
  const [customRes, setCustomRes] = useState("");
  const [customDpi, setCustomDpi] = useState(420);
  const [displayBusy, setDisplayBusy] = useState(false);

  const loadDisplayInfo = useCallback(async () => {
    if (!activeSerial) {
      setDisplayInfo(null);
      return;
    }
    try {
      const info = await api.getDisplayInfo(activeSerial);
      setDisplayInfo(info);
      const density = info.overrideDensity ?? info.physicalDensity;
      if (density) setCustomDpi(density);
      const size = info.overrideSize ?? info.physicalSize;
      if (size) setCustomRes(size);
    } catch {
      // silent if device offline
    }
  }, [activeSerial]);

  useEffect(() => {
    void loadDisplayInfo();
  }, [loadDisplayInfo]);

  const handleSetResolution = async (size: string) => {
    if (!activeSerial) return;
    setDisplayBusy(true);
    try {
      const res = await api.setResolution(activeSerial, size);
      if (res.success) {
        addToast({
          kind: "success",
          title:
            size === "reset" ? "Resolution reset" : `Resolution set to ${size}`,
        });
        await loadDisplayInfo();
      } else {
        addToast({
          kind: "error",
          title: "Failed to set resolution",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set resolution",
        message: formatError(err),
      });
    } finally {
      setDisplayBusy(false);
    }
  };

  const handleSetDensity = async (density: number | null) => {
    if (!activeSerial) return;
    setDisplayBusy(true);
    try {
      const res = await api.setDensity(activeSerial, density);
      if (res.success) {
        addToast({
          kind: "success",
          title:
            density === null
              ? "Density reset"
              : `Density set to ${density} dpi`,
        });
        await loadDisplayInfo();
      } else {
        addToast({
          kind: "error",
          title: "Failed to set density",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set density",
        message: formatError(err),
      });
    } finally {
      setDisplayBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Monitor className="h-4 w-4 text-emerald-500" />
          Display
        </h3>
        <button
          type="button"
          onClick={() => void loadDisplayInfo()}
          disabled={!activeSerial}
          className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          title="Refresh display info"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-zinc-100 bg-zinc-50 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
        <div>
          <span className="text-zinc-400">Physical</span>
          <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
            {displayInfo?.physicalSize ?? "—"}
          </p>
        </div>
        <div>
          <span className="text-zinc-400">Override</span>
          <p className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
            {displayInfo?.overrideSize ?? "None"}
          </p>
        </div>
        <div>
          <span className="text-zinc-400">Physical DPI</span>
          <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
            {displayInfo?.physicalDensity ?? "—"}
          </p>
        </div>
        <div>
          <span className="text-zinc-400">Override DPI</span>
          <p className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
            {displayInfo?.overrideDensity ?? "None"}
          </p>
        </div>
      </div>

      {/* Quick resolution presets */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {RESOLUTION_PRESETS.map((res) => (
          <button
            key={res}
            type="button"
            disabled={!activeSerial || displayBusy}
            onClick={() => void handleSetResolution(res)}
            className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[10px] font-medium text-zinc-700 hover:border-emerald-500/50 hover:text-emerald-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          >
            {res}
          </button>
        ))}
      </div>

      {/* Custom WxH */}
      <div className="mt-3 flex gap-1.5">
        <input
          type="text"
          value={customRes}
          onChange={(e) => setCustomRes(e.target.value)}
          placeholder="1080x2400"
          className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <button
          type="button"
          disabled={!activeSerial || displayBusy || !customRes.trim()}
          onClick={() => void handleSetResolution(customRes.trim())}
          className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
        >
          Set
        </button>
        <button
          type="button"
          disabled={!activeSerial || displayBusy}
          onClick={() => void handleSetResolution("reset")}
          title="Reset resolution"
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* DPI slider */}
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-medium text-zinc-600 dark:text-zinc-400">
            Density (DPI)
          </span>
          <span className="font-mono text-zinc-900 dark:text-zinc-200">
            {customDpi}
          </span>
        </div>
        <input
          type="range"
          min={160}
          max={640}
          step={20}
          value={customDpi}
          onChange={(e) => setCustomDpi(Number(e.target.value))}
          className="w-full accent-emerald-500"
        />
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            disabled={!activeSerial || displayBusy}
            onClick={() => void handleSetDensity(customDpi)}
            className="flex-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
          >
            Apply {customDpi} DPI
          </button>
          <button
            type="button"
            disabled={!activeSerial || displayBusy}
            onClick={() => void handleSetDensity(null)}
            title="Reset density"
            className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}
