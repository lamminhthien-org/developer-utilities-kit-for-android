import { Loader2, Play, Search, Trash2 } from "lucide-react";
import {
  computeLogicalViewport,
  type DeviceScreenTemplate,
} from "../../data/deviceScreens";
import {
  CutoutGraphic,
  NotchBadge,
  type BrandFilter,
} from "./ScreenSimPrimitives";

interface BrandTab {
  id: BrandFilter;
  label: string;
  count: number;
}

interface TemplateLibraryProps {
  brandTabs: BrandTab[];
  brandFilter: BrandFilter;
  setBrandFilter: (filter: BrandFilter) => void;
  search: string;
  setSearch: (value: string) => void;
  filteredTemplates: DeviceScreenTemplate[];
  selectedId: string;
  activeSerial: string | null;
  applying: boolean;
  applyingTemplateId: string | null;
  onSelectTemplate: (tpl: DeviceScreenTemplate) => void;
  onApplyTemplate: (tpl: DeviceScreenTemplate) => void;
  onDeleteCustomTemplate: (id: string) => void;
}

export function TemplateLibrary({
  brandTabs,
  brandFilter,
  setBrandFilter,
  search,
  setSearch,
  filteredTemplates,
  selectedId,
  activeSerial,
  applying,
  applyingTemplateId,
  onSelectTemplate,
  onApplyTemplate,
  onDeleteCustomTemplate,
}: TemplateLibraryProps) {
  return (
    <div className="space-y-3 xl:col-span-8">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {brandTabs.map((tab) => {
            const active = brandFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBrandFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {tab.label}
                <span
                  className={`ml-1.5 text-[10px] ${
                    active ? "text-emerald-100" : "text-zinc-400"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search model, res, notch…"
            className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-3 text-xs text-zinc-800 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          />
        </div>
      </div>

      {filteredTemplates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No matching screen templates
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Try another brand filter or search term, or save a custom template from the right panel.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {filteredTemplates.map((tpl) => {
            const isSelected = tpl.id === selectedId;
            const vp = computeLogicalViewport(
              tpl.width,
              tpl.height,
              tpl.density,
            );
            const isBusy = applying && applyingTemplateId === tpl.id;
            const aspect = tpl.height / tpl.width;
            const miniH = Math.min(48, Math.max(32, Math.round(24 * aspect)));
            const miniW = Math.max(20, Math.round(miniH / aspect));

            return (
              <div
                key={tpl.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectTemplate(tpl)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectTemplate(tpl);
                  }
                }}
                className={`group flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all ${
                  isSelected
                    ? "border-emerald-500/70 bg-emerald-500/5 ring-1 ring-emerald-500/30 dark:bg-emerald-500/10"
                    : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-zinc-700"
                }`}
              >
                {/* Mini phone silhouette */}
                <div className="flex h-14 w-12 shrink-0 items-center justify-center">
                  <div
                    className={`relative overflow-hidden border-2 bg-gradient-to-b from-zinc-200 to-zinc-300 dark:from-zinc-700 dark:to-zinc-800 ${
                      isSelected
                        ? "border-emerald-500"
                        : "border-zinc-400 dark:border-zinc-600"
                    }`}
                    style={{
                      width: `${miniW}px`,
                      height: `${miniH}px`,
                      borderRadius: `${Math.max(3, Math.round(tpl.cornerRadiusDp / 4))}px`,
                    }}
                  >
                    <CutoutGraphic notchType={tpl.notchType} compact />
                  </div>
                </div>

                {/* Specs */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {tpl.name}
                    </span>
                    {tpl.isCustom && (
                      <span className="rounded bg-purple-500/15 px-1 py-0.5 text-[9px] font-semibold text-purple-600 dark:text-purple-300">
                        Custom
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {tpl.series} · {tpl.aspectRatio} · {tpl.screenInches}&quot; · {tpl.refreshRate}Hz
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {tpl.width}×{tpl.height}
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {tpl.density} dpi
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-800/70 dark:text-zinc-400">
                      {vp.widthDp}×{vp.heightDp}dp
                    </span>
                    <NotchBadge notchType={tpl.notchType} />
                  </div>
                </div>

                {/* Quick actions */}
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <button
                    type="button"
                    disabled={!activeSerial || applying}
                    onClick={(e) => {
                      e.stopPropagation();
                      onApplyTemplate(tpl);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    Apply
                  </button>

                  {tpl.isCustom && (
                    <button
                      type="button"
                      title="Delete custom template"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomTemplate(tpl.id);
                      }}
                      className="rounded p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
