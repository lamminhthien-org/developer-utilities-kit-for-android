import {
  AlertTriangle,
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  CUTOUT_OVERLAY_OPTIONS,
  type DeviceScreenTemplate,
  type NotchType,
} from "../../data/deviceScreens";
import type { ScreenSimApplyResult, ScreenSimState } from "../../lib/types";
import { CutoutGraphic, NotchBadge } from "./ScreenSimPrimitives";

interface PreviewControlPanelProps {
  selectedTemplate: DeviceScreenTemplate;
  draftWidth: number;
  setDraftWidth: (val: number) => void;
  draftHeight: number;
  setDraftHeight: (val: number) => void;
  draftDensity: number;
  setDraftDensity: (val: number) => void;
  draftCutout: string | null;
  setDraftCutout: (val: string | null) => void;
  draftNotchType: NotchType;
  setDraftNotchType: (val: NotchType) => void;
  draftCornerRadius: number;
  draftViewport: {
    widthDp: number;
    heightDp: number;
    bucket: string;
    smallestWidthDp: number;
  };
  previewDims: { width: number; height: number };
  applyRes: boolean;
  setApplyRes: (val: boolean) => void;
  applyDpi: boolean;
  setApplyDpi: (val: boolean) => void;
  applyCutout: boolean;
  setApplyCutout: (val: boolean) => void;
  simState: ScreenSimState | null;
  availableOverlaySet: Set<string>;
  activeSerial: string | null;
  applying: boolean;
  savingCustom: boolean;
  setSavingCustom: (val: boolean) => void;
  customName: string;
  setCustomName: (val: string) => void;
  lastResult: ScreenSimApplyResult | null;
  adbCommandPreview: string[];
  onApply: () => void;
  onSaveCustomTemplate: () => void;
}

export function PreviewControlPanel({
  selectedTemplate,
  draftWidth,
  setDraftWidth,
  draftHeight,
  setDraftHeight,
  draftDensity,
  setDraftDensity,
  draftCutout,
  setDraftCutout,
  draftNotchType,
  setDraftNotchType,
  draftCornerRadius,
  draftViewport,
  previewDims,
  applyRes,
  setApplyRes,
  applyDpi,
  setApplyDpi,
  applyCutout,
  setApplyCutout,
  simState,
  availableOverlaySet,
  activeSerial,
  applying,
  savingCustom,
  setSavingCustom,
  customName,
  setCustomName,
  lastResult,
  adbCommandPreview,
  onApply,
  onSaveCustomTemplate,
}: PreviewControlPanelProps) {
  return (
    <div className="xl:col-span-4">
      <div className="sticky top-6 space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {selectedTemplate.name}
            </h3>
            <p className="text-[11px] text-zinc-500">
              {selectedTemplate.notchLabel}
              {selectedTemplate.notes ? ` · ${selectedTemplate.notes}` : ""}
            </p>
          </div>
          <NotchBadge notchType={draftNotchType} />
        </div>

        {/* Proportional visual phone preview */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 py-5 dark:border-zinc-800 dark:bg-zinc-950">
          <div
            className="relative flex flex-col items-center justify-center overflow-hidden border-[3px] border-zinc-800 bg-gradient-to-br from-emerald-500/10 via-zinc-900 to-sky-500/10 shadow-xl transition-all duration-200 dark:border-zinc-600"
            style={{
              width: `${previewDims.width}px`,
              height: `${previewDims.height}px`,
              borderRadius: `${Math.max(6, Math.round(draftCornerRadius * 0.75))}px`,
            }}
          >
            <CutoutGraphic notchType={draftNotchType} />
            {/* Subtle status bar safe-area line */}
            <div className="pointer-events-none absolute inset-x-0 top-6 border-b border-dashed border-white/15" />
            <div className="px-2 text-center">
              <div className="font-mono text-xs font-semibold text-white">
                {draftWidth}×{draftHeight}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-emerald-300">
                {draftViewport.widthDp}×{draftViewport.heightDp} dp
              </div>
              <div className="mt-1 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[9px] text-zinc-300">
                {draftDensity} dpi · {draftViewport.bucket} · sw
                {draftViewport.smallestWidthDp}dp
              </div>
            </div>
            {/* Subtle gesture nav indicator */}
            <div className="pointer-events-none absolute bottom-1.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-white/30" />
          </div>
        </div>

        {/* Editable controls */}
        <div className="space-y-3">
          {/* Resolution */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={applyRes}
                  onChange={(e) => setApplyRes(e.target.checked)}
                  className="rounded border-zinc-300 accent-emerald-500"
                />
                Display Resolution (px)
              </span>
              <button
                type="button"
                onClick={() => {
                  const prevW = draftWidth;
                  setDraftWidth(draftHeight);
                  setDraftHeight(prevW);
                }}
                className="inline-flex items-center gap-1 text-[10px] text-zinc-500 hover:text-emerald-500"
              >
                <ArrowLeftRight className="h-3 w-3" />
                Rotate
              </button>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={240}
                max={5000}
                value={draftWidth}
                onChange={(e) => setDraftWidth(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                placeholder="Width"
              />
              <input
                type="number"
                min={240}
                max={5000}
                value={draftHeight}
                onChange={(e) => setDraftHeight(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                placeholder="Height"
              />
            </div>
          </div>

          {/* Density */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={applyDpi}
                  onChange={(e) => setApplyDpi(e.target.checked)}
                  className="rounded border-zinc-300 accent-emerald-500"
                />
                Density (DPI)
              </span>
              <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                {draftDensity} dpi · {draftViewport.bucket}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={160}
                max={680}
                step={10}
                value={draftDensity}
                onChange={(e) => setDraftDensity(Number(e.target.value))}
                className="flex-1 accent-emerald-500"
              />
              <input
                type="number"
                min={120}
                max={800}
                value={draftDensity}
                onChange={(e) => setDraftDensity(Number(e.target.value) || 120)}
                className="w-16 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Notch / Cutout Overlay */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={applyCutout}
                onChange={(e) => setApplyCutout(e.target.checked)}
                className="rounded border-zinc-300 accent-emerald-500"
              />
              Display Cutout / Notch Overlay
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {CUTOUT_OVERLAY_OPTIONS.map((opt) => {
                const selected = draftCutout === opt.packageName;
                const supported =
                  !opt.packageName ||
                  !simState ||
                  simState.availableCutouts.length === 0 ||
                  availableOverlaySet.has(opt.packageName);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDraftCutout(opt.packageName);
                      setDraftNotchType(opt.notchType);
                    }}
                    title={
                      supported
                        ? opt.description
                        : `${opt.description} (not listed on connected device)`
                    }
                    className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      selected
                        ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selected ? (
                      <Check className="h-3 w-3 shrink-0" />
                    ) : !supported ? (
                      <AlertTriangle className="h-3 w-3 shrink-0 text-amber-500" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={
              !activeSerial ||
              applying ||
              (!applyRes && !applyDpi && !applyCutout)
            }
            onClick={onApply}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {applying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {activeSerial
              ? `Apply to ${activeSerial}`
              : "Connect a device to apply"}
          </button>

          {savingCustom ? (
            <div className="flex gap-1.5">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onSaveCustomTemplate();
                }}
                placeholder="e.g. Client QA Phone"
                autoFocus
                className="flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
              <button
                type="button"
                onClick={onSaveCustomTemplate}
                className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavingCustom(false);
                  setCustomName("");
                }}
                className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs text-zinc-500 dark:border-zinc-700"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSavingCustom(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save as Custom Template
            </button>
          )}
        </div>

        {/* Result feedback */}
        {lastResult && (
          <div
            className={`rounded-lg border p-2.5 text-[11px] ${
              lastResult.success && !lastResult.cutoutWarning
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {lastResult.success && !lastResult.cutoutWarning ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              Last Apply Result
            </div>
            <ul className="mt-1 space-y-0.5 pl-5 text-[10px] list-disc">
              {lastResult.messages.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {/* ADB Command preview */}
        {adbCommandPreview.length > 0 && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              ADB Commands
            </div>
            <pre className="overflow-x-auto font-mono text-[10px] leading-relaxed text-zinc-600 dark:text-zinc-400">
              {adbCommandPreview.join("\n")}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
