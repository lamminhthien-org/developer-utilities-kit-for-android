import { useCallback, useState } from "react";
import { api } from "../../lib/tauri";
import type {
  InputMappingEntry,
  OcrDetectionResult,
  OcrTextBox,
  UiDebugFlags,
  UiNode,
  UiSnapshot,
} from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import type { InspectorMode, OcrModelChoice } from "../../store/uiInspector";

interface UseInspectorActionsParams {
  activeSerial: string | null;
  snapshot: UiSnapshot | null;
  debugFlags: UiDebugFlags;
  ocrModel: OcrModelChoice;
  inputMappings: InputMappingEntry[];
  setSnapshot: (snapshot: UiSnapshot | null, serial: string | null) => void;
  setDebugFlags: (
    updater: UiDebugFlags | ((prev: UiDebugFlags) => UiDebugFlags),
  ) => void;
  setSelectedId: (id: string | null) => void;
  setExpandedIds: (
    updater: Set<string> | ((prev: Set<string>) => Set<string>),
  ) => void;
  setInspectorMode: (mode: InspectorMode) => void;
  setOcrResult: (result: OcrDetectionResult | null) => void;
  addInputMapping: (entry: InputMappingEntry) => void;
  setHoveredId: (id: string | null) => void;
  setHoveredOcrId: (id: string | null) => void;
}

export function useInspectorActions({
  activeSerial,
  snapshot,
  debugFlags,
  ocrModel,
  inputMappings,
  setSnapshot,
  setDebugFlags,
  setSelectedId,
  setExpandedIds,
  setInspectorMode,
  setOcrResult,
  addInputMapping,
  setHoveredId,
  setHoveredOcrId,
}: UseInspectorActionsParams) {
  const addToast = useUiStore((s) => s.addToast);

  const [capturing, setCapturing] = useState(false);
  const [scanningOcr, setScanningOcr] = useState(false);
  const [tapping, setTapping] = useState(false);
  const [updatingFlags, setUpdatingFlags] = useState(false);

  const handleCapture = useCallback(async () => {
    if (!activeSerial) {
      addToast({
        kind: "error",
        title: "No device selected",
        message: "Select an online Android device to inspect its UI hierarchy.",
      });
      return;
    }

    setCapturing(true);
    try {
      const snap = await api.captureUiSnapshot(activeSerial);
      setSnapshot(snap, activeSerial);
      setHoveredId(null);

      // Default expand first 2 levels for easy browsing
      const nextExpanded = new Set<string>();
      const expandLevels = (node: UiNode, depth: number) => {
        if (depth < 2 && node.children.length > 0) {
          nextExpanded.add(node.id);
          for (const child of node.children) expandLevels(child, depth + 1);
        }
      };
      if (snap.root) {
        expandLevels(snap.root, 0);
        setSelectedId(snap.root.id);
      } else {
        setSelectedId(null);
      }
      setExpandedIds(nextExpanded);

      addToast({
        kind: "success",
        title: "UI snapshot captured",
        message: `${snap.nodeCount} nodes · ${snap.screenWidth}×${snap.screenHeight}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to capture UI",
        message: formatError(err),
      });
    } finally {
      setCapturing(false);
    }
  }, [
    activeSerial,
    addToast,
    setExpandedIds,
    setHoveredId,
    setSelectedId,
    setSnapshot,
  ]);

  const handleToggleLayoutBounds = async () => {
    if (!activeSerial) return;
    const next = !debugFlags.layoutBounds;
    setUpdatingFlags(true);
    try {
      const res = await api.setLayoutBounds(activeSerial, next);
      if (res.success) {
        setDebugFlags((prev) => ({ ...prev, layoutBounds: next }));
        addToast({ kind: "success", title: res.message });
      } else {
        addToast({
          kind: "error",
          title: "Failed to update layout bounds",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to update layout bounds",
        message: formatError(err),
      });
    } finally {
      setUpdatingFlags(false);
    }
  };

  const handleChangeOverdraw = async (mode: string) => {
    if (!activeSerial) return;
    setUpdatingFlags(true);
    try {
      const res = await api.setGpuOverdraw(activeSerial, mode);
      if (res.success) {
        setDebugFlags((prev) => ({ ...prev, overdraw: mode }));
        addToast({ kind: "success", title: res.message });
      } else {
        addToast({
          kind: "error",
          title: "Failed to update GPU overdraw",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to update GPU overdraw",
        message: formatError(err),
      });
    } finally {
      setUpdatingFlags(false);
    }
  };

  const handleExportXml = () => {
    if (!snapshot?.rawXml) return;
    try {
      const blob = new Blob([snapshot.rawXml], { type: "application/xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      a.href = url;
      a.download = `ui-hierarchy-${stamp}.xml`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast({ kind: "success", title: "XML exported" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Export failed",
        message: formatError(err),
      });
    }
  };

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      addToast({ kind: "success", title: `Copied ${label}` });
    } catch {
      addToast({ kind: "error", title: `Failed to copy ${label}` });
    }
  };

  const handleTapCoords = async (x: number, y: number, label?: string) => {
    if (!activeSerial) return;
    setTapping(true);
    try {
      const res = await api.tapPoint(activeSerial, x, y);
      if (res.success) {
        addToast({
          kind: "success",
          title: label ? `Tapped ${label} (${x}, ${y})` : `Tapped (${x}, ${y})`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Tap failed",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Tap failed",
        message: formatError(err),
      });
    } finally {
      setTapping(false);
    }
  };

  const handleRunOcr = useCallback(async () => {
    if (!snapshot?.screenDataUrl) {
      addToast({
        kind: "warning",
        title: "No screenshot",
        message: "Capture a screen first before running OCR.",
      });
      return;
    }

    setScanningOcr(true);
    setInspectorMode("ocr");
    try {
      const result = await api.runOcrOnSnapshot(snapshot.screenDataUrl, ocrModel);
      setOcrResult(result);
      setHoveredOcrId(null);
      addToast({
        kind: "success",
        title: `OCR detected ${result.boxes.length} text region${result.boxes.length === 1 ? "" : "s"}`,
        message: `${result.modelName} · ${result.elapsedMs} ms`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "OCR scan failed",
        message: formatError(err),
      });
    } finally {
      setScanningOcr(false);
    }
  }, [
    snapshot?.screenDataUrl,
    ocrModel,
    addToast,
    setHoveredOcrId,
    setInspectorMode,
    setOcrResult,
  ]);

  const handleAddOcrMapping = (box: OcrTextBox) => {
    if (!snapshot) return;
    const entry: InputMappingEntry = {
      id: `map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: box.text,
      source: "ocr",
      x: box.centerX,
      y: box.centerY,
      normX: Number(box.normX.toFixed(4)),
      normY: Number(box.normY.toFixed(4)),
      screenWidth: snapshot.screenWidth,
      screenHeight: snapshot.screenHeight,
      confidence: Number(box.confidence.toFixed(3)),
    };
    addInputMapping(entry);
    addToast({
      kind: "success",
      title: `Added "${box.text}"`,
      message: `(${box.centerX}, ${box.centerY})`,
    });
  };

  const handleExportMappingsJson = () => {
    if (inputMappings.length === 0) return;
    try {
      const payload = JSON.stringify(inputMappings, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      a.href = url;
      a.download = `input-mappings-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast({ kind: "success", title: "Input mappings exported" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Export failed",
        message: formatError(err),
      });
    }
  };

  return {
    capturing,
    scanningOcr,
    tapping,
    updatingFlags,
    handleCapture,
    handleToggleLayoutBounds,
    handleChangeOverdraw,
    handleExportXml,
    handleCopy,
    handleTapCoords,
    handleRunOcr,
    handleAddOcrMapping,
    handleExportMappingsJson,
  };
}
