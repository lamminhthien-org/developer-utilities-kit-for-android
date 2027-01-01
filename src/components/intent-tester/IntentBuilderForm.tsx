import { Bookmark, Loader2, Play, Plus, Trash2, X } from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppPackage, IntentExtra } from "../../lib/types";
import { COMMON_ACTIONS, type ExtraKind } from "./utils";

interface IntentBuilderFormProps {
  activeSerial: string | null;
  apps: AppPackage[];
  loadingApps: boolean;
  builderMode: "activity" | "broadcast";
  onBuilderModeChange: (mode: "activity" | "broadcast") => void;
  wait: boolean;
  onWaitChange: (value: boolean) => void;
  action: string;
  onActionChange: (value: string) => void;
  component: string;
  onComponentChange: (value: string) => void;
  uri: string;
  onUriChange: (value: string) => void;
  targetPackage: string;
  onTargetPackageChange: (value: string) => void;
  flags: string;
  onFlagsChange: (value: string) => void;
  categories: string[];
  categoryDraft: string;
  onCategoryDraftChange: (value: string) => void;
  onAddCategory: () => void;
  onRemoveCategory: (category: string) => void;
  extras: IntentExtra[];
  onAddExtra: () => void;
  onUpdateExtra: (idx: number, patch: Partial<IntentExtra>) => void;
  onRemoveExtra: (idx: number) => void;
  presetName: string;
  onPresetNameChange: (value: string) => void;
  onSavePreset: () => void;
  running: boolean;
  onExecute: () => void;
}

export function IntentBuilderForm({
  activeSerial,
  apps,
  loadingApps,
  builderMode,
  onBuilderModeChange,
  wait,
  onWaitChange,
  action,
  onActionChange,
  component,
  onComponentChange,
  uri,
  onUriChange,
  targetPackage,
  onTargetPackageChange,
  flags,
  onFlagsChange,
  categories,
  categoryDraft,
  onCategoryDraftChange,
  onAddCategory,
  onRemoveCategory,
  extras,
  onAddExtra,
  onUpdateExtra,
  onRemoveExtra,
  presetName,
  onPresetNameChange,
  onSavePreset,
  running,
  onExecute,
}: IntentBuilderFormProps) {
  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
      {/* Activity vs Broadcast toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
          <button
            type="button"
            onClick={() => onBuilderModeChange("activity")}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              builderMode === "activity"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            Start Activity (am start)
          </button>
          <button
            type="button"
            onClick={() => onBuilderModeChange("broadcast")}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              builderMode === "broadcast"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            Broadcast (am broadcast)
          </button>
        </div>

        {builderMode === "activity" && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={wait}
              onChange={(e) => onWaitChange(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-emerald-500"
            />
            Wait (<code className="font-mono text-[11px]">-W</code>)
          </label>
        )}
      </div>

      {/* Action */}
      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Action (-a)
        </label>
        <input
          type="text"
          value={action}
          onChange={(e) => onActionChange(e.target.value)}
          placeholder="android.intent.action.MAIN"
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <div className="mt-1.5 flex flex-wrap gap-1">
          {COMMON_ACTIONS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => onActionChange(a)}
              className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:border-emerald-500/40 hover:text-emerald-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-emerald-400"
            >
              {a.split(".").pop()}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Component (-n)
          </label>
          <input
            type="text"
            value={component}
            onChange={(e) => onComponentChange(e.target.value)}
            placeholder="com.example.app/.MainActivity"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Data URI (-d)
          </label>
          <input
            type="text"
            value={uri}
            onChange={(e) => onUriChange(e.target.value)}
            placeholder="Optional data URI"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Package (-p)
          </label>
          <AppSelector
            apps={apps}
            value={targetPackage || null}
            onChange={(val) => onTargetPackageChange(val ?? "")}
            disabled={!activeSerial || loadingApps}
            allLabel="None"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Flags (-f or --activity-*)
          </label>
          <input
            type="text"
            value={flags}
            onChange={(e) => onFlagsChange(e.target.value)}
            placeholder="0x10000000 or --activity-clear-top"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Categories */}
      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Categories (-c)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={categoryDraft}
            onChange={(e) => onCategoryDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAddCategory();
              }
            }}
            placeholder="android.intent.category.DEFAULT"
            className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={onAddCategory}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
        {categories.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {cat}
                <button
                  type="button"
                  onClick={() => onRemoveCategory(cat)}
                  className="text-zinc-400 hover:text-red-500"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Typed Extras */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Extras
          </label>
          <button
            type="button"
            onClick={onAddExtra}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <Plus className="h-3 w-3" />
            Add Extra
          </button>
        </div>
        {extras.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-3 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
            No extras added
          </div>
        ) : (
          <div className="space-y-2">
            {extras.map((extra, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <select
                  value={extra.kind}
                  onChange={(e) =>
                    onUpdateExtra(idx, { kind: e.target.value as ExtraKind })
                  }
                  className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                >
                  <option value="string">String</option>
                  <option value="bool">Bool</option>
                  <option value="int">Int</option>
                  <option value="long">Long</option>
                  <option value="float">Float</option>
                </select>
                <input
                  type="text"
                  value={extra.key}
                  onChange={(e) => onUpdateExtra(idx, { key: e.target.value })}
                  placeholder="key"
                  className="w-36 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
                <input
                  type="text"
                  value={extra.value}
                  onChange={(e) => onUpdateExtra(idx, { value: e.target.value })}
                  placeholder={extra.kind === "bool" ? "true / false" : "value"}
                  className="min-w-[120px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => onRemoveExtra(idx)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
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
          onClick={onExecute}
          disabled={!activeSerial || running}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-45"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {builderMode === "broadcast" ? "Send Broadcast" : "Start Activity"}
        </button>
      </div>
    </div>
  );
}
