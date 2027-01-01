import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DEVICE_BRANDS,
  DEVICE_SCREEN_TEMPLATES,
  computeLogicalViewport,
  loadCustomTemplates,
  saveCustomTemplates,
  type DeviceScreenTemplate,
  type NotchType,
} from "../../data/deviceScreens";
import { api } from "../../lib/tauri";
import type { ScreenSimApplyResult, ScreenSimState } from "../../lib/types";
import { useDevicesStore } from "../../store/devices";
import { formatError, useUiStore } from "../../store/ui";
import {
  cutoutShortLabel,
  gcd,
  type BrandFilter,
} from "./ScreenSimPrimitives";

export function useScreenSim() {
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

  // Scaled preview box dimensions (max 156px wide, max 264px tall)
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

  return {
    onlineDevices,
    activeSerial,
    setActiveSerial,
    brandFilter,
    setBrandFilter,
    search,
    setSearch,
    selectedId,
    selectedTemplate,
    filteredTemplates,
    brandTabs,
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
    loadingState,
    applying,
    applyingTemplateId,
    lastResult,
    savingCustom,
    setSavingCustom,
    customName,
    setCustomName,
    availableOverlaySet,
    adbCommandPreview,
    hasOverride,
    loadDeviceState,
    selectTemplate,
    applyConfigToDevice,
    handleResetDevice,
    handleSaveCustomTemplate,
    handleDeleteCustomTemplate,
  };
}
