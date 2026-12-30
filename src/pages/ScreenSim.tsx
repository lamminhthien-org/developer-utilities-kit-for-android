import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CUTOUT_OVERLAY_OPTIONS,
  DEVICE_BRANDS,
  DEVICE_SCREEN_TEMPLATES,
  computeLogicalViewport,
  loadCustomTemplates,
  saveCustomTemplates,
  type DeviceBrand,
  type DeviceScreenTemplate,
  type NotchType,
} from "../data/deviceScreens";
import { api } from "../lib/tauri";
import type { ScreenSimApplyResult, ScreenSimState } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type BrandFilter = "All" | DeviceBrand | "Custom";

function CutoutGraphic({
  notchType,
  compact = false,
}: {
  notchType: NotchType;
  compact?: boolean;
}) {
  if (notchType === "none") return null;

  if (notchType === "punch_hole") {
    return (
      <div
        className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-1.5" : "h-3 w-3"
        }`}
      />
    );
  }

  if (notchType === "punch_hole_left") {
    return (
      <div
        className={`absolute left-2 top-1.5 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-1.5" : "h-3 w-3"
        }`}
      />
    );
  }

  if (notchType === "waterdrop") {
    return (
      <div
        className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-b-full bg-zinc-950 ${
          compact ? "h-2 w-2.5" : "h-4 w-5"
        }`}
      />
    );
  }

  if (notchType === "tall_notch") {
    return (
      <div
        className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-b-lg bg-zinc-950 ${
          compact ? "h-2 w-5" : "h-5 w-16"
        }`}
      />
    );
  }

  if (notchType === "pill") {
    return (
      <div
        className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-3.5" : "h-3 w-9"
        }`}
      />
    );
  }

  if (notchType === "double") {
    return (
      <>
        <div
          className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-b-md bg-zinc-950 ${
            compact ? "h-1.5 w-4" : "h-3.5 w-14"
          }`}
        />
        <div
          className={`absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-md bg-zinc-950 ${
            compact ? "h-1.5 w-4" : "h-3.5 w-14"
          }`}
        />
      </>
    );
  }

  // waterfall
  return (
    <>
      <div
        className={`absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-500/25 to-transparent ${
          compact ? "w-1" : "w-2.5"
        }`}
      />
      <div
        className={`absolute inset-y-0 right-0 bg-gradient-to-l from-emerald-500/25 to-transparent ${
          compact ? "w-1" : "w-2.5"
        }`}
      />
      <div
        className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-1.5" : "h-3 w-3"
        }`}
      />
    </>
  );
}

function NotchBadge({ notchType }: { notchType: NotchType }) {
  const styles: Record<NotchType, string> = {
    none: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
    punch_hole: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    punch_hole_left: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    waterdrop: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    tall_notch: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
    pill: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    double: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    waterfall: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  };
  const label: Record<NotchType, string> = {
    none: "No Cutout",
    punch_hole: "Punch-Hole",
    punch_hole_left: "Corner Hole",
    waterdrop: "Waterdrop",
    tall_notch: "Tall Notch",
    pill: "Pill",
    double: "Double",
    waterfall: "Waterfall",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ${styles[notchType]}`}
    >
      {label[notchType]}
    </span>
  );
}

function cutoutShortLabel(pkg: string | null): string {
  if (!pkg) return "Default / None";
  const found = CUTOUT_OVERLAY_OPTIONS.find((o) => o.packageName === pkg);
  if (found) return found.label;
  return pkg.split(".").pop() ?? pkg;
}

export function ScreenSimPage() {
  const devices = useDevicesStore((s) => s.devices);
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const setActiveSerial = useDevicesStore((s) => s.setActiveSerial);
  const addToast = useUiStore((s) => s.addToast);

  const onlineDevices = useMemo(
    () => devices.filter((d) => d.state === "device"),
    [devices],
  );

  const [customTemplates, setCustomTemplates] = useState<DeviceScreenTemplate[]>(
    () => loadCustomTemplates(),
  );
  const [brandFilter, setBrandFilter] = useState<BrandFilter>("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(
    DEVICE_SCREEN_TEMPLATES[0].id,
  );

  // Editable draft config synced from selected template
  const [draftWidth, setDraftWidth] = useState(1440);
  const [draftHeight, setDraftHeight] = useState(3120);
  const [draftDensity, setDraftDensity] = useState(560);
  const [draftCutout, setDraftCutout] = useState<string | null>(
    "com.android.internal.display.cutout.emulation.hole",
  );
  const [draftNotchType, setDraftNotchType] = useState<NotchType>("punch_hole");
  const [draftCornerRadius, setDraftCornerRadius] = useState(12);
  const [applyRes, setApplyRes] = useState(true);
  const [applyDpi, setApplyDpi] = useState(true);
  const [applyCutout, setApplyCutout] = useState(true);

  const [simState, setSimState] = useState<ScreenSimState | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(
    null,
  );
  const [lastResult, setLastResult] = useState<ScreenSimApplyResult | null>(
    null,
  );
  const [savingCustom, setSavingCustom] = useState(false);
  const [customName, setCustomName] = useState("");

  const allTemplates = useMemo(
    () => [...customTemplates, ...DEVICE_SCREEN_TEMPLATES],
    [customTemplates],
  );

  const selectedTemplate = useMemo(
    () => allTemplates.find((t) => t.id === selectedId) ?? DEVICE_SCREEN_TEMPLATES[0],
    [allTemplates, selectedId],
  );

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTemplates.filter((t) => {
      if (brandFilter === "Custom" && !t.isCustom) return false;
      if (
        brandFilter !== "All" &&
        brandFilter !== "Custom" &&
        t.brand !== brandFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.brand.toLowerCase().includes(q) ||
        t.series.toLowerCase().includes(q) ||
        `${t.width}x${t.height}`.includes(q) ||
        `${t.width}×${t.height}`.includes(q) ||
        t.notchLabel.toLowerCase().includes(q) ||
        (t.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allTemplates, brandFilter, search]);

  const loadDeviceState = useCallback(async () => {
    if (!activeSerial) {
      setSimState(null);
      return;
    }
    setLoadingState(true);
    try {
      const state = await api.getScreenSimState(activeSerial);
      setSimState(state);
    } catch {
      setSimState(null);
    } finally {
      setLoadingState(false);
    }
  }, [activeSerial]);

  useEffect(() => {
    void loadDeviceState();
    setLastResult(null);
  }, [loadDeviceState]);

  const selectTemplate = (tpl: DeviceScreenTemplate) => {
    setSelectedId(tpl.id);
    setDraftWidth(tpl.width);
    setDraftHeight(tpl.height);
    setDraftDensity(tpl.density);
    setDraftCutout(tpl.cutoutOverlay);
    setDraftNotchType(tpl.notchType);
    setDraftCornerRadius(tpl.cornerRadiusDp);
  };

  const applyConfigToDevice = async (
    config: {
      width: number;
      height: number;
      density: number;
      cutoutOverlay: string | null;
      label: string;
    },
    templateId?: string,
  ) => {
    if (!activeSerial) {
      addToast({
        kind: "warning",
        title: "No target device selected",
        message: "Connect and select an ADB device first.",
      });
      return;
    }
    setApplying(true);
    if (templateId) setApplyingTemplateId(templateId);
    try {
      const res = await api.applyScreenConfig({
        serial: activeSerial,
        width: applyRes ? config.width : null,
        height: applyRes ? config.height : null,
        density: applyDpi ? config.density : null,
        cutoutOverlay: applyCutout ? (config.cutoutOverlay ?? "none") : null,
      });
      setLastResult(res);
      setSimState(res.state);

      if (res.success && !res.cutoutWarning) {
        addToast({
          kind: "success",
          title: `Applied ${config.label}`,
          message: `Updated ${activeSerial}`,
        });
      } else if (res.success && res.cutoutWarning) {
        addToast({
          kind: "warning",
          title: `Applied ${config.label} (cutout note)`,
          message: res.cutoutWarning,
        });
      } else {
        addToast({
          kind: "error",
          title: "Screen config partially failed",
          message: res.messages.join(" · "),
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to apply screen config",
        message: formatError(err),
      });
    } finally {
      setApplying(false);
      setApplyingTemplateId(null);
    }
  };

  const handleResetDevice = async () => {
    if (!activeSerial) return;
    setApplying(true);
    try {
      const res = await api.resetScreenConfig(activeSerial);
      setLastResult(res);
      setSimState(res.state);
      addToast({
        kind: res.success ? "success" : "warning",
        title: res.success ? "Screen reset to physical" : "Reset completed with warnings",
        message: activeSerial,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to reset screen",
        message: formatError(err),
      });
    } finally {
      setApplying(false);
    }
  };

  const handleSaveCustomTemplate = () => {
    const trimmed = customName.trim();
    if (!trimmed) {
      addToast({
        kind: "warning",
        title: "Template name required",
        message: "Enter a name for your custom screen spec.",
      });
      return;
    }
    const w = Math.max(240, Math.min(5000, Math.round(draftWidth)));
    const h = Math.max(240, Math.min(5000, Math.round(draftHeight)));
    const dpi = Math.max(120, Math.min(800, Math.round(draftDensity)));
    const g = gcd(w, h);
    const ratio = `${Math.round((w / g) * 10) / 10}:${Math.round((h / g) * 10) / 10}`;
    const newTpl: DeviceScreenTemplate = {
      id: `custom-${Date.now()}`,
      brand: "Other",
      series: "Custom",
      name: trimmed,
      year: new Date().getFullYear(),
      width: w,
      height: h,
      density: dpi,
      ppi: dpi,
      screenInches: 6.5,
      aspectRatio: ratio,
      refreshRate: 60,
      notchType: draftNotchType,
      notchLabel: cutoutShortLabel(draftCutout),
      cutoutOverlay: draftCutout,
      cornerRadiusDp: draftCornerRadius,
      isCustom: true,
    };
    const next = [newTpl, ...customTemplates];
    setCustomTemplates(next);
    saveCustomTemplates(next);
    setSelectedId(newTpl.id);
    setCustomName("");
    setSavingCustom(false);
    addToast({
      kind: "success",
      title: `Saved "${trimmed}"`,
      message: `${w}×${h} · ${dpi} dpi`,
    });
  };

  const handleDeleteCustomTemplate = (id: string) => {
    const next = customTemplates.filter((t) => t.id !== id);
    setCustomTemplates(next);
    saveCustomTemplates(next);
    if (selectedId === id) {
      selectTemplate(DEVICE_SCREEN_TEMPLATES[0]);
    }
    addToast({ kind: "info", title: "Removed custom template" });
  };

  const draftViewport = computeLogicalViewport(
    Math.max(240, draftWidth),
    Math.max(240, draftHeight),
    Math.max(120, draftDensity),
  );

  // Scaled preview box dimensions (max 156px wide, max 272px tall)
  const previewDims = useMemo(() => {
    const safeW = Math.max(240, draftWidth);
    const safeH = Math.max(240, draftHeight);
    const maxW = 156;
    const maxH = 264;
    const scale = Math.min(maxW / safeW, maxH / safeH);
    return {
      width: Math.max(68, Math.round(safeW * scale)),
      height: Math.max(68, Math.round(safeH * scale)),
    };
  }, [draftWidth, draftHeight]);

  const adbCommandPreview = useMemo(() => {
    const s = activeSerial ?? "<serial>";
    const cmds: string[] = [];
    if (applyRes) cmds.push(`adb -s ${s} shell wm size ${draftWidth}x${draftHeight}`);
    if (applyDpi) cmds.push(`adb -s ${s} shell wm density ${draftDensity}`);
    if (applyCutout) {
      if (draftCutout) {
        cmds.push(`adb -s ${s} shell cmd overlay enable ${draftCutout}`);
      } else {
        cmds.push(`adb -s ${s} shell cmd overlay disable <active-cutout-overlay>`);
      }
    }
    return cmds;
  }, [activeSerial, applyRes, applyDpi, applyCutout, draftWidth, draftHeight, draftDensity, draftCutout]);

  const availableOverlaySet = useMemo(
    () => new Set((simState?.availableCutouts ?? []).map((o) => o.packageName)),
    [simState],
  );

  const brandTabs: { id: BrandFilter; label: string; count: number }[] = [
    { id: "All", label: "All", count: allTemplates.length },
    ...DEVICE_BRANDS.map((b) => ({
      id: b as BrandFilter,
      label: b,
      count: DEVICE_SCREEN_TEMPLATES.filter((t) => t.brand === b).length,
    })),
    { id: "Custom", label: "Custom", count: customTemplates.length },
  ];

  const hasOverride =
    Boolean(simState?.overrideSize) ||
    Boolean(simState?.overrideDensity) ||
    Boolean(simState?.activeCutoutOverlay);

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Screen Simulator
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Simulate Samsung Galaxy S, Galaxy A, OPPO, Vivo, and custom screen
            resolutions, densities, and notch/cutout overlays on any connected ADB device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
            <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
            <select
              value={activeSerial ?? ""}
              onChange={(e) => setActiveSerial(e.target.value || null)}
              disabled={onlineDevices.length === 0}
              className="bg-transparent text-xs font-medium text-zinc-800 outline-none dark:text-zinc-200"
            >
              {onlineDevices.length === 0 ? (
                <option value="">No online devices</option>
              ) : (
                onlineDevices.map((d) => (
                  <option key={d.serial} value={d.serial}>
                    {d.model ? `${d.model} · ${d.serial}` : d.serial}
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void loadDeviceState()}
            disabled={!activeSerial || loadingState}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingState ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => void handleResetDevice()}
            disabled={!activeSerial || applying}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All
          </button>
        </div>
      </div>

      {/* Live device state bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Resolution
            </span>
            {simState?.overrideSize && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                Simulated
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {simState?.overrideSize ?? simState?.physicalSize ?? "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Physical: {simState?.physicalSize ?? "—"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Density
            </span>
            {simState?.densityBucket && (
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {simState.densityBucket}
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {simState?.overrideDensity ?? simState?.physicalDensity
              ? `${simState?.overrideDensity ?? simState?.physicalDensity} dpi`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Physical: {simState?.physicalDensity ? `${simState.physicalDensity} dpi` : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Logical Viewport
          </span>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {simState?.viewportDp ?? "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Smallest width:{" "}
            {simState?.smallestWidthDp ? `sw${simState.smallestWidthDp}dp` : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Active Cutout
            </span>
            {hasOverride && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" title="Simulation active" />
            )}
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {cutoutShortLabel(simState?.activeCutoutOverlay ?? null)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {activeSerial
              ? `${simState?.availableCutouts.length ?? 0} overlays supported`
              : "Select a device"}
          </p>
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Template Library */}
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
                    onClick={() => selectTemplate(tpl)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectTemplate(tpl);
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
                          selectTemplate(tpl);
                          void applyConfigToDevice(
                            {
                              width: tpl.width,
                              height: tpl.height,
                              density: tpl.density,
                              cutoutOverlay: tpl.cutoutOverlay,
                              label: tpl.name,
                            },
                            tpl.id,
                          );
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
                            handleDeleteCustomTemplate(tpl.id);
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

        {/* Right: Visual Preview & Controls */}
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
                onClick={() =>
                  void applyConfigToDevice({
                    width: draftWidth,
                    height: draftHeight,
                    density: draftDensity,
                    cutoutOverlay: draftCutout,
                    label: selectedTemplate.name,
                  })
                }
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
                      if (e.key === "Enter") handleSaveCustomTemplate();
                    }}
                    placeholder="e.g. Client QA Phone"
                    autoFocus
                    className="flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomTemplate}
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
      </div>
    </div>
  );
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}
