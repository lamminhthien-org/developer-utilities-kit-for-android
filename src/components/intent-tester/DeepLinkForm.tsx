import { Bookmark, Loader2, Play } from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppPackage } from "../../lib/types";

interface DeepLinkFormProps {
  activeSerial: string | null;
  apps: AppPackage[];
  loadingApps: boolean;
  uri: string;
  onUriChange: (value: string) => void;
  targetPackage: string;
  onTargetPackageChange: (value: string) => void;
  action: string;
  onActionChange: (value: string) => void;
  wait: boolean;
  onWaitChange: (value: boolean) => void;
  presetName: string;
  onPresetNameChange: (value: string) => void;
  onSavePreset: () => void;
  running: boolean;
  onLaunch: () => void;
}

export function DeepLinkForm({
  activeSerial,
  apps,
  loadingApps,
  uri,
  onUriChange,
  targetPackage,
  onTargetPackageChange,
  action,
  onActionChange,
  wait,
  onWaitChange,
  presetName,
  onPresetNameChange,
  onSavePreset,
  running,
  onLaunch,
}: DeepLinkFormProps) {
  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Deep Link / URI
        </label>
        <input
          type="text"
          value={uri}
          onChange={(e) => onUriChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !running) {
              onLaunch();
            }
          }}
          placeholder="https://example.com/product/42 or myapp://home"
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Target Package (optional)
          </label>
          <div className="flex flex-col gap-1.5">
            <AppSelector
              apps={apps}
              value={targetPackage || null}
              onChange={(val) => onTargetPackageChange(val ?? "")}
              disabled={!activeSerial || loadingApps}
              allLabel="Any matching app"
              placeholder="Filter installed apps…"
            />
            <input
              type="text"
              value={targetPackage}
              onChange={(e) => onTargetPackageChange(e.target.value)}
              placeholder="Or type package name (e.g. com.example.app)"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Action (optional override)
          </label>
          <input
            type="text"
            value={action}
            onChange={(e) => onActionChange(e.target.value)}
            placeholder="android.intent.action.VIEW"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={wait}
              onChange={(e) => onWaitChange(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-300 accent-emerald-500"
            />
            Wait for launch completion (<code className="font-mono text-[11px]">-W</code>)
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={presetName}
            onChange={(e) => onPresetNameChange(e.target.value)}
            placeholder="Preset name…"
            className="w-40 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          />
          <button
            type="button"
            onClick={onSavePreset}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Bookmark className="h-3.5 w-3.5" />
            Save
          </button>
        </div>

        <button
          type="button"
          onClick={onLaunch}
          disabled={!activeSerial || running || !uri.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-45"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          Launch Deep Link
        </button>
      </div>
    </div>
  );
}
