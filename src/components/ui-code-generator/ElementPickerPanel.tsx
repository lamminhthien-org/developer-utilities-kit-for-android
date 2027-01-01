import { Search } from "lucide-react";
import type { UiNode } from "../../lib/types";
import {
  shortClassName,
  shortResourceId,
  type GeneratorFormat,
} from "../../lib/uiInspectorGenerators";

interface ElementPickerPanelProps {
  format: GeneratorFormat;
  activeSerial: string | null;
  screenName: string;
  packageName: string;
  includeSerial: boolean;
  includeSleepSeconds: number;
  clickableOnly: boolean;
  includeLabeled: boolean;
  includeZeroBounds: boolean;
  search: string;
  candidates: UiNode[];
  selectedIds: Set<string>;
  visibleSelectedCount: number;
  onScreenNameChange: (val: string) => void;
  onPackageNameChange: (val: string) => void;
  onIncludeSerialChange: (val: boolean) => void;
  onIncludeSleepSecondsChange: (val: number) => void;
  onClickableOnlyChange: (val: boolean) => void;
  onIncludeLabeledChange: (val: boolean) => void;
  onIncludeZeroBoundsChange: (val: boolean) => void;
  onSearchChange: (val: string) => void;
  onToggleNode: (id: string) => void;
  onSelectAllVisible: () => void;
  onClearAllVisible: () => void;
}

export function ElementPickerPanel({
  format,
  activeSerial,
  screenName,
  packageName,
  includeSerial,
  includeSleepSeconds,
  clickableOnly,
  includeLabeled,
  includeZeroBounds,
  search,
  candidates,
  selectedIds,
  visibleSelectedCount,
  onScreenNameChange,
  onPackageNameChange,
  onIncludeSerialChange,
  onIncludeSleepSecondsChange,
  onClickableOnlyChange,
  onIncludeLabeledChange,
  onIncludeZeroBoundsChange,
  onSearchChange,
  onToggleNode,
  onSelectAllVisible,
  onClearAllVisible,
}: ElementPickerPanelProps) {
  return (
    <div className="flex min-h-0 flex-col border-b border-zinc-200 lg:col-span-4 lg:border-b-0 lg:border-r dark:border-zinc-800">
      {/* Metadata Config */}
      <div className="space-y-2.5 border-b border-zinc-200 p-3.5 dark:border-zinc-800">
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Screen Name
            </span>
            <input
              type="text"
              value={screenName}
              onChange={(e) => onScreenNameChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Package
            </span>
            <input
              type="text"
              value={packageName}
              onChange={(e) => onPackageNameChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={clickableOnly}
              onChange={(e) => onClickableOnlyChange(e.target.checked)}
              className="rounded border-zinc-300 accent-emerald-600"
            />
            Clickable only
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeLabeled}
              onChange={(e) => onIncludeLabeledChange(e.target.checked)}
              disabled={!clickableOnly}
              className="rounded border-zinc-300 accent-emerald-600 disabled:opacity-40"
            />
            + Labeled text
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeZeroBounds}
              onChange={(e) => onIncludeZeroBoundsChange(e.target.checked)}
              className="rounded border-zinc-300 accent-emerald-600"
            />
            Zero bounds
          </label>
        </div>

        {format === "adb" && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] dark:bg-zinc-900">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={includeSerial}
                disabled={!activeSerial}
                onChange={(e) => onIncludeSerialChange(e.target.checked)}
                className="rounded border-zinc-300 accent-emerald-600"
              />
              Include <code className="font-mono">-s serial</code>
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              Delay
              <input
                type="number"
                min={0}
                max={10}
                step={0.5}
                value={includeSleepSeconds}
                onChange={(e) =>
                  onIncludeSleepSecondsChange(
                    Math.max(0, Number(e.target.value) || 0),
                  )
                }
                className="w-12 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              s
            </label>
          </div>
        )}
      </div>

      {/* Element Picker Header */}
      <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Elements ({visibleSelectedCount}/{candidates.length})
          </span>
          <div className="flex items-center gap-2 text-[10px]">
            <button
              type="button"
              onClick={onSelectAllVisible}
              className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={onClearAllVisible}
              className="text-zinc-500 hover:underline dark:text-zinc-400"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter elements…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Element List */}
      <div className="flex-1 overflow-auto p-1.5">
        {candidates.length === 0 ? (
          <div className="flex h-32 items-center justify-center p-4 text-center text-xs text-zinc-400">
            No elements match the current filter.
          </div>
        ) : (
          candidates.map((node) => {
            const checked = selectedIds.has(node.id);
            const displayText =
              node.text ||
              node.contentDesc ||
              (node.resourceId ? shortResourceId(node.resourceId) : "");
            return (
              <label
                key={node.id}
                className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                  checked
                    ? "bg-emerald-500/10 text-zinc-900 dark:bg-emerald-500/15 dark:text-zinc-100"
                    : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleNode(node.id)}
                  className="mt-0.5 rounded border-zinc-300 accent-emerald-600"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-semibold text-zinc-800 dark:text-zinc-200">
                      {shortClassName(node.className)}
                    </span>
                    {node.bounds && (
                      <span className="font-mono text-[10px] text-zinc-400">
                        ({node.bounds.centerX}, {node.bounds.centerY})
                      </span>
                    )}
                  </div>
                  {displayText && (
                    <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                      {displayText}
                    </div>
                  )}
                </div>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
