import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FolderTree,
  Grid,
  Layers,
  Loader2,
  MapPin,
  MousePointerClick,
  Plus,
  ScanText,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { UiCodeGeneratorModal } from "../components/UiCodeGeneratorModal";
import { api } from "../lib/tauri";
import type { InputMappingEntry, OcrTextBox, UiNode } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";
import {
  useUiInspectorStore,
  type OcrModelChoice,
} from "../store/uiInspector";

interface FlatNode {
  node: UiNode;
  depth: number;
  parentId: string | null;
}

function shortClassName(className: string): string {
  const parts = className.split(".");
  return parts[parts.length - 1] || className || "View";
}

function shortResourceId(resourceId: string): string {
  const idx = resourceId.indexOf(":id/");
  return idx >= 0 ? resourceId.slice(idx + 4) : resourceId;
}

function flattenTree(root: UiNode | null): {
  list: FlatNode[];
  byId: Map<string, UiNode>;
  parentMap: Map<string, string | null>;
} {
  const list: FlatNode[] = [];
  const byId = new Map<string, UiNode>();
  const parentMap = new Map<string, string | null>();

  if (!root) return { list, byId, parentMap };

  const walk = (node: UiNode, depth: number, parentId: string | null) => {
    list.push({ node, depth, parentId });
    byId.set(node.id, node);
    parentMap.set(node.id, parentId);
    for (const child of node.children) {
      walk(child, depth + 1, node.id);
    }
  };

  walk(root, 0, null);
  return { list, byId, parentMap };
}

function getAncestorIds(
  nodeId: string,
  parentMap: Map<string, string | null>,
): string[] {
  const ancestors: string[] = [];
  let cur = parentMap.get(nodeId) ?? null;
  while (cur) {
    ancestors.push(cur);
    cur = parentMap.get(cur) ?? null;
  }
  return ancestors;
}

function buildXPath(
  node: UiNode,
  byId: Map<string, UiNode>,
  parentMap: Map<string, string | null>,
): string {
  if (node.resourceId) {
    return `//*[@resource-id="${node.resourceId.replace(/"/g, '\\"')}"]`;
  }
  if (node.contentDesc) {
    return `//*[@content-desc="${node.contentDesc.replace(/"/g, '\\"')}"]`;
  }
  if (node.text) {
    return `//${node.className || "*"}[@text="${node.text.replace(/"/g, '\\"')}"]`;
  }

  // Positional XPath fallback
  const segments: string[] = [];
  let current: UiNode | undefined = node;
  while (current && current.className !== "hierarchy") {
    const parentId: string | null = parentMap.get(current.id) ?? null;
    const parent: UiNode | undefined = parentId ? byId.get(parentId) : undefined;
    const cls = current.className || "*";
    if (parent) {
      const sameClass = parent.children.filter(
        (c: UiNode) => (c.className || "*") === cls,
      );
      if (sameClass.length > 1) {
        const pos = sameClass.findIndex((c: UiNode) => c.id === current!.id) + 1;
        segments.unshift(`${cls}[${pos}]`);
      } else {
        segments.unshift(cls);
      }
    } else {
      segments.unshift(cls);
    }
    current = parent;
  }
  return `//${segments.join("/") || "*"}`;
}

function matchesSearch(node: UiNode, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return (
    node.text.toLowerCase().includes(q) ||
    node.resourceId.toLowerCase().includes(q) ||
    node.className.toLowerCase().includes(q) ||
    node.contentDesc.toLowerCase().includes(q) ||
    node.packageName.toLowerCase().includes(q)
  );
}

function nodeArea(node: UiNode): number {
  if (!node.bounds) return Number.POSITIVE_INFINITY;
  return node.bounds.width * node.bounds.height;
}

function findSmallestNodeAtPoint(
  nodes: FlatNode[],
  x: number,
  y: number,
): UiNode | null {
  let best: UiNode | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  let bestDepth = -1;

  for (const { node, depth } of nodes) {
    const b = node.bounds;
    if (!b || b.width <= 0 || b.height <= 0) continue;
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) {
      const area = b.width * b.height;
      if (area < bestArea || (area === bestArea && depth > bestDepth)) {
        best = node;
        bestArea = area;
        bestDepth = depth;
      }
    }
  }

  return best;
}

export function UiInspectorPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const snapshot = useUiInspectorStore((s) => s.snapshot);
  const setSnapshot = useUiInspectorStore((s) => s.setSnapshot);
  const debugFlags = useUiInspectorStore((s) => s.debugFlags);
  const setDebugFlags = useUiInspectorStore((s) => s.setDebugFlags);
  const selectedId = useUiInspectorStore((s) => s.selectedId);
  const setSelectedId = useUiInspectorStore((s) => s.setSelectedId);
  const expandedIds = useUiInspectorStore((s) => s.expandedIds);
  const setExpandedIds = useUiInspectorStore((s) => s.setExpandedIds);
  const showOverlayBoxes = useUiInspectorStore((s) => s.showOverlayBoxes);
  const setShowOverlayBoxes = useUiInspectorStore((s) => s.setShowOverlayBoxes);
  const search = useUiInspectorStore((s) => s.search);
  const setSearch = useUiInspectorStore((s) => s.setSearch);
  const clickableOnly = useUiInspectorStore((s) => s.clickableOnly);
  const setClickableOnly = useUiInspectorStore((s) => s.setClickableOnly);
  const inspectorMode = useUiInspectorStore((s) => s.inspectorMode);
  const setInspectorMode = useUiInspectorStore((s) => s.setInspectorMode);
  const ocrModel = useUiInspectorStore((s) => s.ocrModel);
  const setOcrModel = useUiInspectorStore((s) => s.setOcrModel);
  const ocrResult = useUiInspectorStore((s) => s.ocrResult);
  const setOcrResult = useUiInspectorStore((s) => s.setOcrResult);
  const selectedOcrId = useUiInspectorStore((s) => s.selectedOcrId);
  const setSelectedOcrId = useUiInspectorStore((s) => s.setSelectedOcrId);
  const ocrSearch = useUiInspectorStore((s) => s.ocrSearch);
  const setOcrSearch = useUiInspectorStore((s) => s.setOcrSearch);
  const pickPointMode = useUiInspectorStore((s) => s.pickPointMode);
  const setPickPointMode = useUiInspectorStore((s) => s.setPickPointMode);
  const inputMappings = useUiInspectorStore((s) => s.inputMappings);
  const addInputMapping = useUiInspectorStore((s) => s.addInputMapping);
  const updateInputMappingLabel = useUiInspectorStore(
    (s) => s.updateInputMappingLabel,
  );
  const removeInputMapping = useUiInspectorStore((s) => s.removeInputMapping);
  const clearInputMappings = useUiInspectorStore((s) => s.clearInputMappings);

  const [capturing, setCapturing] = useState(false);
  const [scanningOcr, setScanningOcr] = useState(false);
  const [tapping, setTapping] = useState(false);
  const [updatingFlags, setUpdatingFlags] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredOcrId, setHoveredOcrId] = useState<string | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);

  const treeItemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const svgRef = useRef<SVGSVGElement | null>(null);

  const { list: flatNodes, byId, parentMap } = useMemo(
    () => flattenTree(snapshot?.root ?? null),
    [snapshot?.root],
  );

  // Sync debug flags whenever device changes
  useEffect(() => {
    if (!activeSerial) return;
    let cancelled = false;
    api
      .getUiDebugFlags(activeSerial)
      .then((flags) => {
        if (!cancelled) setDebugFlags(flags);
      })
      .catch(() => {
        // Silently ignore if device is offline or props unreadable
      });
    return () => {
      cancelled = true;
    };
  }, [activeSerial]);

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
  }, [activeSerial, addToast, setExpandedIds, setSelectedId, setSnapshot]);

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

  const selectNode = useCallback(
    (nodeId: string, scrollIntoView = false) => {
      setSelectedId(nodeId);
      const ancestors = getAncestorIds(nodeId, parentMap);
      if (ancestors.length > 0) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          let changed = false;
          for (const a of ancestors) {
            if (!next.has(a)) {
              next.add(a);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      if (scrollIntoView) {
        requestAnimationFrame(() => {
          const el = treeItemRefs.current.get(nodeId);
          el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
      }
    },
    [parentMap],
  );

  // Filter matching logic
  const isFiltering = search.trim().length > 0 || clickableOnly;

  const { matchedIds, visibleIds } = useMemo(() => {
    const matched = new Set<string>();
    const visible = new Set<string>();
    const q = search.trim();

    if (!isFiltering) {
      for (const { node } of flatNodes) {
        visible.add(node.id);
      }
      return { matchedIds: matched, visibleIds: visible };
    }

    for (const { node } of flatNodes) {
      const okClickable = !clickableOnly || node.clickable;
      const okSearch = matchesSearch(node, q);
      if (okClickable && okSearch) {
        matched.add(node.id);
        visible.add(node.id);
        for (const anc of getAncestorIds(node.id, parentMap)) {
          visible.add(anc);
        }
      }
    }

    return { matchedIds: matched, visibleIds: visible };
  }, [flatNodes, search, clickableOnly, isFiltering, parentMap]);

  const toggleExpand = (nodeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    const next = new Set<string>();
    for (const { node } of flatNodes) {
      if (node.children.length > 0) next.add(node.id);
    }
    setExpandedIds(next);
  };

  const handleCollapseAll = () => {
    if (snapshot?.root) {
      setExpandedIds(new Set([snapshot.root.id]));
    } else {
      setExpandedIds(new Set());
    }
  };

  const visibleTreeRows = useMemo(() => {
    if (!snapshot?.root) return [];
    const rows: FlatNode[] = [];
    const walk = (node: UiNode, depth: number, parentId: string | null) => {
      if (!visibleIds.has(node.id)) return;
      rows.push({ node, depth, parentId });
      const expanded = isFiltering || expandedIds.has(node.id);
      if (expanded) {
        for (const child of node.children) {
          walk(child, depth + 1, node.id);
        }
      }
    };
    walk(snapshot.root, 0, null);
    return rows;
  }, [snapshot?.root, visibleIds, isFiltering, expandedIds]);

  const selectedNode = selectedId ? byId.get(selectedId) ?? null : null;
  const hoveredNode = hoveredId ? byId.get(hoveredId) ?? null : null;

  const selectedXPath = useMemo(
    () => (selectedNode ? buildXPath(selectedNode, byId, parentMap) : ""),
    [selectedNode, byId, parentMap],
  );

  const handleTapCoords = async (x: number, y: number, label?: string) => {
    if (!activeSerial) return;
    setTapping(true);
    try {
      const res = await api.tapPoint(activeSerial, x, y);
      if (res.success) {
        addToast({
          kind: "success",
          title: label
            ? `Tapped ${label} (${x}, ${y})`
            : `Tapped (${x}, ${y})`,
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

  const handleTapCenter = async () => {
    if (!selectedNode?.bounds) return;
    await handleTapCoords(
      selectedNode.bounds.centerX,
      selectedNode.bounds.centerY,
    );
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
  }, [snapshot?.screenDataUrl, ocrModel, addToast, setInspectorMode, setOcrResult]);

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

  const filteredOcrBoxes = useMemo(() => {
    const boxes = ocrResult?.boxes ?? [];
    const q = ocrSearch.trim().toLowerCase();
    if (!q) return boxes;
    return boxes.filter((b) => b.text.toLowerCase().includes(q));
  }, [ocrResult?.boxes, ocrSearch]);

  const selectedOcrBox = useMemo(
    () => (ocrResult?.boxes ?? []).find((b) => b.id === selectedOcrId) ?? null,
    [ocrResult?.boxes, selectedOcrId],
  );

  const hoveredOcrBox = useMemo(
    () => (ocrResult?.boxes ?? []).find((b) => b.id === hoveredOcrId) ?? null,
    [ocrResult?.boxes, hoveredOcrId],
  );

  const findSmallestOcrBoxAtPoint = (x: number, y: number): OcrTextBox | null => {
    const boxes = ocrResult?.boxes ?? [];
    let best: OcrTextBox | null = null;
    let bestArea = Number.POSITIVE_INFINITY;
    for (const box of boxes) {
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        const area = box.width * box.height;
        if (area < bestArea) {
          best = box;
          bestArea = area;
        }
      }
    }
    return best;
  };

  const getDeviceCoordsFromEvent = (
    e: ReactMouseEvent<SVGSVGElement>,
  ): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg || !snapshot) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((e.clientX - rect.left) / rect.width) * snapshot.screenWidth;
    const y = ((e.clientY - rect.top) / rect.height) * snapshot.screenHeight;
    return { x, y };
  };

  const handleCanvasMouseMove = (e: ReactMouseEvent<SVGSVGElement>) => {
    const pt = getDeviceCoordsFromEvent(e);
    if (!pt) return;
    if (inspectorMode === "ocr") {
      setHoveredId(null);
      const hit = findSmallestOcrBoxAtPoint(pt.x, pt.y);
      setHoveredOcrId(hit?.id ?? null);
    } else {
      setHoveredOcrId(null);
      const hit = findSmallestNodeAtPoint(flatNodes, pt.x, pt.y);
      setHoveredId(hit?.id ?? null);
    }
  };

  const handleCanvasClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    const pt = getDeviceCoordsFromEvent(e);
    if (!pt || !snapshot) return;

    if (inspectorMode === "ocr" && pickPointMode) {
      const x = Math.round(pt.x);
      const y = Math.round(pt.y);
      const entry: InputMappingEntry = {
        id: `map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: `Point ${inputMappings.length + 1}`,
        source: "manual",
        x,
        y,
        normX: Number((x / snapshot.screenWidth).toFixed(4)),
        normY: Number((y / snapshot.screenHeight).toFixed(4)),
        screenWidth: snapshot.screenWidth,
        screenHeight: snapshot.screenHeight,
      };
      addInputMapping(entry);
      addToast({
        kind: "success",
        title: `Pinned ${entry.label}`,
        message: `(${x}, ${y})`,
      });
      return;
    }

    if (inspectorMode === "ocr") {
      const hit = findSmallestOcrBoxAtPoint(pt.x, pt.y);
      if (hit) {
        setSelectedOcrId(hit.id);
      }
      return;
    }

    const hit = findSmallestNodeAtPoint(flatNodes, pt.x, pt.y);
    if (hit) {
      selectNode(hit.id, true);
    }
  };

  const flags = selectedNode
    ? [
        { label: "clickable", active: selectedNode.clickable },
        { label: "enabled", active: selectedNode.enabled },
        { label: "focusable", active: selectedNode.focusable },
        { label: "focused", active: selectedNode.focused },
        { label: "scrollable", active: selectedNode.scrollable },
        { label: "selected", active: selectedNode.selected },
        { label: "checkable", active: selectedNode.checkable },
        { label: "checked", active: selectedNode.checked },
        { label: "password", active: selectedNode.password },
      ]
    : [];

  return (
    <div className="flex h-full min-w-0 flex-col gap-3 overflow-y-auto p-5">
      {/* Header & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                UI Layout Inspector
              </h1>
              {snapshot && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {snapshot.nodeCount} nodes
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Capture live view hierarchy (`uiautomator dump`), inspect bounds, copy selectors, and toggle layout debug flags.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCapture()}
            disabled={capturing || !activeSerial}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            {capturing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            Capture UI
          </button>

          <button
            type="button"
            onClick={() => void handleRunOcr()}
            disabled={scanningOcr || !snapshot}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-amber-500 disabled:opacity-45"
            title="Detect text bounding boxes on the screenshot using bundled PaddleOCR / RapidOCR (ONNX)"
          >
            {scanningOcr ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ScanText className="h-3.5 w-3.5" />
            )}
            {scanningOcr ? "Scanning…" : "Detect Text (OCR)"}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleLayoutBounds()}
            disabled={updatingFlags || !activeSerial}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              debugFlags.layoutBounds
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
            title="Toggle Android debug.layout property"
          >
            <Grid className="h-3.5 w-3.5" />
            Layout Bounds
          </button>

          <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-900">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              GPU Overdraw
            </span>
            <select
              value={debugFlags.overdraw === "false" ? "false" : "show"}
              onChange={(e) => void handleChangeOverdraw(e.target.value)}
              disabled={updatingFlags || !activeSerial}
              className="bg-transparent text-xs font-medium text-zinc-800 outline-none disabled:opacity-50 dark:text-zinc-200"
            >
              <option value="false">Off</option>
              <option value="show">Show</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setGeneratorOpen(true)}
            disabled={!snapshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-400"
            title="Generate JSON instructions, ADB commands, Markdown doc, or Appium + Cucumber tests"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generate
          </button>

          <button
            type="button"
            onClick={() => void handleCopy("XML", snapshot?.rawXml ?? "")}
            disabled={!snapshot?.rawXml}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            title="Copy raw XML to clipboard"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy XML
          </button>

          <button
            type="button"
            onClick={handleExportXml}
            disabled={!snapshot?.rawXml}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export XML
          </button>
        </div>
      </div>

      {/* Main 3-Column Responsive Workspace */}
      {!snapshot ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
            <Smartphone className="h-6 w-6" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {activeSerial
              ? "Ready to inspect UI hierarchy"
              : "No active device selected"}
          </h2>
          <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? "Click Capture UI to take a screenshot and dump the live view tree from your device."
              : "Connect or select an Android device from the top bar to start inspecting layouts."}
          </p>
          <button
            type="button"
            onClick={() => void handleCapture()}
            disabled={capturing || !activeSerial}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            {capturing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            Capture UI
          </button>
        </div>
      ) : (
        <div className="grid min-h-[420px] min-w-0 flex-1 grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-12">
          {/* Column 1: Screenshot Canvas with Interactive Overlay */}
          <div className="flex min-h-[360px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5" />
                {snapshot.screenWidth}×{snapshot.screenHeight}
              </span>
              <button
                type="button"
                onClick={() => setShowOverlayBoxes((v) => !v)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                {showOverlayBoxes ? (
                  <>
                    <Eye className="h-3 w-3" />
                    Boxes On
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" />
                    Boxes Off
                  </>
                )}
              </button>
            </div>

            <div className="relative flex flex-1 items-center justify-center overflow-auto bg-zinc-100 p-3 dark:bg-zinc-950/80">
              <div
                className="relative max-h-full max-w-full overflow-hidden rounded-lg border border-zinc-300 bg-black shadow-md dark:border-zinc-700"
                style={{
                  aspectRatio:
                    snapshot.screenWidth > 0 && snapshot.screenHeight > 0
                      ? `${snapshot.screenWidth} / ${snapshot.screenHeight}`
                      : undefined,
                }}
              >
                <img
                  src={snapshot.screenDataUrl}
                  alt="Device screen"
                  draggable={false}
                  className="block h-full w-full select-none object-contain"
                />
                {snapshot.screenWidth > 0 && snapshot.screenHeight > 0 && (
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${snapshot.screenWidth} ${snapshot.screenHeight}`}
                    onMouseMove={handleCanvasMouseMove}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={handleCanvasClick}
                    className="absolute inset-0 h-full w-full cursor-crosshair"
                  >
                    {/* Subtle outlines for all nodes (Hierarchy mode) */}
                    {inspectorMode === "hierarchy" &&
                      showOverlayBoxes &&
                      flatNodes.map(({ node }) => {
                        const b = node.bounds;
                        if (!b || b.width <= 0 || b.height <= 0) return null;
                        if (node.id === selectedId || node.id === hoveredId) {
                          return null;
                        }
                        return (
                          <rect
                            key={node.id}
                            x={b.left}
                            y={b.top}
                            width={b.width}
                            height={b.height}
                            fill="transparent"
                            stroke={
                              node.clickable
                                ? "rgba(16, 185, 129, 0.35)"
                                : "rgba(161, 161, 170, 0.25)"
                            }
                            strokeWidth={Math.max(
                              1,
                              snapshot.screenWidth / 700,
                            )}
                          />
                        );
                      })}

                    {/* Hovered node highlight */}
                    {inspectorMode === "hierarchy" &&
                      hoveredNode?.bounds &&
                      hoveredNode.id !== selectedId && (
                        <rect
                          x={hoveredNode.bounds.left}
                          y={hoveredNode.bounds.top}
                          width={hoveredNode.bounds.width}
                          height={hoveredNode.bounds.height}
                          fill="rgba(14, 165, 233, 0.16)"
                          stroke="#0ea5e9"
                          strokeWidth={Math.max(2, snapshot.screenWidth / 320)}
                          strokeDasharray="8 5"
                        />
                      )}

                    {/* Selected node highlight */}
                    {inspectorMode === "hierarchy" && selectedNode?.bounds && (
                      <g>
                        <rect
                          x={selectedNode.bounds.left}
                          y={selectedNode.bounds.top}
                          width={selectedNode.bounds.width}
                          height={selectedNode.bounds.height}
                          fill="rgba(16, 185, 129, 0.2)"
                          stroke="#10b981"
                          strokeWidth={Math.max(3, snapshot.screenWidth / 260)}
                        />
                        <circle
                          cx={selectedNode.bounds.centerX}
                          cy={selectedNode.bounds.centerY}
                          r={Math.max(6, snapshot.screenWidth / 120)}
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth={Math.max(2, snapshot.screenWidth / 380)}
                        />
                      </g>
                    )}

                    {/* OCR text boxes overlay */}
                    {inspectorMode === "ocr" &&
                      showOverlayBoxes &&
                      (ocrResult?.boxes ?? []).map((box) => {
                        const isSel = box.id === selectedOcrId;
                        const isHov = box.id === hoveredOcrId;
                        return (
                          <g key={box.id}>
                            <rect
                              x={box.left}
                              y={box.top}
                              width={box.width}
                              height={box.height}
                              fill={
                                isSel
                                  ? "rgba(245, 158, 11, 0.28)"
                                  : isHov
                                    ? "rgba(14, 165, 233, 0.22)"
                                    : "rgba(245, 158, 11, 0.08)"
                              }
                              stroke={
                                isSel
                                  ? "#f59e0b"
                                  : isHov
                                    ? "#0ea5e9"
                                    : "rgba(245, 158, 11, 0.7)"
                              }
                              strokeWidth={Math.max(
                                isSel ? 3 : 2,
                                snapshot.screenWidth / (isSel ? 260 : 520),
                              )}
                            />
                            {isSel && (
                              <circle
                                cx={box.centerX}
                                cy={box.centerY}
                                r={Math.max(6, snapshot.screenWidth / 120)}
                                fill="#f59e0b"
                                stroke="#ffffff"
                                strokeWidth={Math.max(
                                  2,
                                  snapshot.screenWidth / 380,
                                )}
                              />
                            )}
                          </g>
                        );
                      })}

                    {/* Saved Input Mapping Pins */}
                    {inspectorMode === "ocr" &&
                      inputMappings.map((m, idx) => (
                        <g key={m.id}>
                          <circle
                            cx={m.x}
                            cy={m.y}
                            r={Math.max(12, snapshot.screenWidth / 65)}
                            fill="rgba(168, 85, 247, 0.85)"
                            stroke="#ffffff"
                            strokeWidth={Math.max(2, snapshot.screenWidth / 380)}
                          />
                          <text
                            x={m.x}
                            y={m.y}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontWeight="bold"
                            fontSize={Math.max(12, snapshot.screenWidth / 65)}
                          >
                            {idx + 1}
                          </text>
                        </g>
                      ))}
                  </svg>
                )}
              </div>

              {/* Hover status pill */}
              {inspectorMode === "hierarchy" && hoveredNode && (
                <div className="pointer-events-none absolute bottom-2 left-2 right-2 truncate rounded-md bg-zinc-900/90 px-2 py-1 font-mono text-[10px] text-zinc-100 shadow">
                  <span className="text-sky-400">
                    {shortClassName(hoveredNode.className)}
                  </span>
                  {hoveredNode.resourceId && (
                    <span className="ml-1.5 text-emerald-300">
                      #{shortResourceId(hoveredNode.resourceId)}
                    </span>
                  )}
                  {hoveredNode.text && (
                    <span className="ml-1.5 text-zinc-300">
                      &ldquo;{hoveredNode.text}&rdquo;
                    </span>
                  )}
                  {hoveredNode.bounds && (
                    <span className="ml-1.5 text-zinc-400">
                      ({hoveredNode.bounds.width}×{hoveredNode.bounds.height})
                    </span>
                  )}
                </div>
              )}
              {inspectorMode === "ocr" && hoveredOcrBox && (
                <div className="pointer-events-none absolute bottom-2 left-2 right-2 truncate rounded-md bg-zinc-900/90 px-2 py-1 font-mono text-[10px] text-zinc-100 shadow">
                  <span className="text-amber-400">
                    &ldquo;{hoveredOcrBox.text}&rdquo;
                  </span>
                  <span className="ml-1.5 text-zinc-300">
                    ({hoveredOcrBox.centerX}, {hoveredOcrBox.centerY})
                  </span>
                  <span className="ml-1.5 text-emerald-400">
                    {Math.round(hoveredOcrBox.confidence * 100)}%
                  </span>
                </div>
              )}
              {inspectorMode === "ocr" && pickPointMode && !hoveredOcrBox && (
                <div className="pointer-events-none absolute bottom-2 left-2 right-2 truncate rounded-md bg-purple-700/90 px-2 py-1 text-center text-[10px] font-medium text-white shadow">
                  Click anywhere on the screenshot to pin an (x, y) input mapping
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Searchable View Hierarchy Tree OR OCR Text List */}
          <div className="flex min-h-[320px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center gap-1 border-b border-zinc-200 bg-zinc-50/70 p-1.5 dark:border-zinc-800 dark:bg-zinc-950/40">
              <button
                type="button"
                onClick={() => {
                  setInspectorMode("hierarchy");
                  setPickPointMode(false);
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  inspectorMode === "hierarchy"
                    ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:ring-zinc-700"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <FolderTree className="h-3.5 w-3.5" />
                Hierarchy
              </button>
              <button
                type="button"
                onClick={() => setInspectorMode("ocr")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  inspectorMode === "ocr"
                    ? "bg-white text-amber-700 shadow-sm ring-1 ring-amber-500/30 dark:bg-zinc-800 dark:text-amber-400 dark:ring-amber-500/40"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <ScanText className="h-3.5 w-3.5" />
                OCR & Map
                {inputMappings.length > 0 && (
                  <span className="rounded-full bg-purple-500/15 px-1.5 text-[10px] font-semibold text-purple-700 dark:text-purple-400">
                    {inputMappings.length}
                  </span>
                )}
              </button>
            </div>

            {inspectorMode === "hierarchy" ? (
              <>
            <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <FolderTree className="h-3.5 w-3.5" />
                  View Hierarchy
                  {isFiltering && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                      {matchedIds.size} match{matchedIds.size === 1 ? "" : "es"}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    Expand
                  </button>
                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    Collapse
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter text, id, class, desc…"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-7 pr-6 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setClickableOnly((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                    clickableOnly
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                  }`}
                  title="Show only clickable nodes"
                >
                  <MousePointerClick className="h-3 w-3" />
                  Clickable
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-1.5 font-mono text-[11px]">
              {visibleTreeRows.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center p-4 text-center font-sans text-xs text-zinc-400">
                  No nodes match the current filter.
                </div>
              ) : (
                visibleTreeRows.map(({ node, depth }) => {
                  const hasChildren = node.children.length > 0;
                  const isExpanded = isFiltering || expandedIds.has(node.id);
                  const isSelected = node.id === selectedId;
                  const isHovered = node.id === hoveredId;
                  const isMatch = isFiltering && matchedIds.has(node.id);

                  return (
                    <div
                      key={node.id}
                      ref={(el) => {
                        if (el) {
                          treeItemRefs.current.set(node.id, el);
                        } else {
                          treeItemRefs.current.delete(node.id);
                        }
                      }}
                      onClick={() => selectNode(node.id, false)}
                      onMouseEnter={() => setHoveredId(node.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      style={{ paddingLeft: `${depth * 14 + 4}px` }}
                      className={`flex cursor-pointer items-center gap-1 rounded-md py-1 pr-2 transition-colors ${
                        isSelected
                          ? "bg-emerald-500/15 text-emerald-900 ring-1 ring-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-100"
                          : isHovered
                            ? "bg-sky-500/10 dark:bg-sky-500/15"
                            : "hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (hasChildren) toggleExpand(node.id);
                        }}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                          hasChildren
                            ? "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            : "invisible"
                        }`}
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        )}
                      </button>

                      <span
                        className={`shrink-0 font-semibold ${
                          isMatch
                            ? "text-emerald-600 dark:text-emerald-400"
                            : node.clickable
                              ? "text-zinc-900 dark:text-zinc-100"
                              : "text-zinc-600 dark:text-zinc-400"
                        }`}
                      >
                        {shortClassName(node.className)}
                      </span>

                      {node.resourceId && (
                        <span className="truncate text-[10px] text-emerald-600 dark:text-emerald-400">
                          #{shortResourceId(node.resourceId)}
                        </span>
                      )}

                      {node.text && (
                        <span className="truncate text-[10px] text-amber-700 dark:text-amber-400">
                          &ldquo;{node.text}&rdquo;
                        </span>
                      )}

                      {!node.text && node.contentDesc && (
                        <span className="truncate text-[10px] text-sky-600 dark:text-sky-400">
                          [{node.contentDesc}]
                        </span>
                      )}

                      {node.clickable && (
                        <span
                          className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                          title="clickable"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
              </>
            ) : (
              <>
                <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <select
                      value={ocrModel}
                      onChange={(e) =>
                        setOcrModel(e.target.value as OcrModelChoice)
                      }
                      disabled={scanningOcr}
                      title="Choose bundled PaddleOCR recognition model"
                      className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-800 outline-none focus:border-amber-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <option value="latin">Latin Fast · 7.5 MB</option>
                      <option value="vietnamese">Vietnamese · 59 MB</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setPickPointMode((v) => !v)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                        pickPointMode
                          ? "border-purple-500 bg-purple-600 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      }`}
                    >
                      <MapPin className="h-3 w-3" />
                      {pickPointMode ? "Picking…" : "Pick Point"}
                    </button>
                  </div>
                  {ocrResult && (
                    <div className="flex items-center justify-between text-[10px] text-zinc-500 dark:text-zinc-400">
                      <span className="truncate">{ocrResult.modelName}</span>
                      <span className="shrink-0 font-mono">
                        {ocrResult.boxes.length} texts · {ocrResult.elapsedMs} ms
                      </span>
                    </div>
                  )}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={ocrSearch}
                      onChange={(e) => setOcrSearch(e.target.value)}
                      placeholder="Filter detected text…"
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-7 pr-6 text-xs text-zinc-900 outline-none focus:border-amber-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                </div>
                <div className="flex-1 space-y-1 overflow-auto p-1.5">
                  {!ocrResult ? (
                    <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 p-4 text-center text-xs text-zinc-400">
                      <ScanText className="h-6 w-6 opacity-50" />
                      <p>
                        Click <strong className="text-zinc-600 dark:text-zinc-300">Detect Text (OCR)</strong> to scan game UI text, or use <strong className="text-zinc-600 dark:text-zinc-300">Pick Point</strong> to pin icons manually.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleRunOcr()}
                        disabled={scanningOcr}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                      >
                        {scanningOcr ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ScanText className="h-3.5 w-3.5" />
                        )}
                        Run OCR Scan
                      </button>
                    </div>
                  ) : filteredOcrBoxes.length === 0 ? (
                    <div className="p-4 text-center text-xs text-zinc-400">
                      No OCR text matches your filter.
                    </div>
                  ) : (
                    filteredOcrBoxes.map((box) => {
                      const isSel = box.id === selectedOcrId;
                      return (
                        <div
                          key={box.id}
                          onClick={() => setSelectedOcrId(box.id)}
                          onMouseEnter={() => setHoveredOcrId(box.id)}
                          onMouseLeave={() => setHoveredOcrId(null)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                            isSel
                              ? "bg-amber-500/15 ring-1 ring-amber-500/35 dark:bg-amber-500/20"
                              : "hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                              {box.text}
                            </div>
                            <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                              ({box.centerX}, {box.centerY}) ·{" "}
                              {Math.round(box.confidence * 100)}%
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddOcrMapping(box);
                            }}
                            className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-purple-500/30 bg-purple-500/10 px-1.5 py-1 text-[10px] font-medium text-purple-700 hover:bg-purple-500/20 dark:text-purple-400"
                            title="Add to Input Map"
                          >
                            <Plus className="h-3 w-3" />
                            Map
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>

          {/* Column 3: Node Details Inspector OR Input Mapping List */}
          <div className="flex min-h-[320px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            {inspectorMode === "ocr" ? (
              <>
                <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-purple-500" />
                    Input Mapping ({inputMappings.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          "JSON",
                          JSON.stringify(inputMappings, null, 2),
                        )
                      }
                      disabled={inputMappings.length === 0}
                      className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      Copy JSON
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMappingsJson}
                      disabled={inputMappings.length === 0}
                      className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={clearInputMappings}
                      disabled={inputMappings.length === 0}
                      className="rounded px-1.5 py-0.5 text-[10px] text-rose-500 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-950/40"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-auto p-3 text-xs">
                  {selectedOcrBox && (
                    <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            &ldquo;{selectedOcrBox.text}&rdquo;
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                            ({selectedOcrBox.centerX}, {selectedOcrBox.centerY}) ·
                            norm ({selectedOcrBox.normX.toFixed(3)},{" "}
                            {selectedOcrBox.normY.toFixed(3)}) ·{" "}
                            {Math.round(selectedOcrBox.confidence * 100)}%
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddOcrMapping(selectedOcrBox)}
                          className="inline-flex items-center justify-center gap-1 rounded-md bg-purple-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-purple-500"
                        >
                          <Plus className="h-3 w-3" />
                          Add to Map
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleTapCoords(
                              selectedOcrBox.centerX,
                              selectedOcrBox.centerY,
                              selectedOcrBox.text,
                            )
                          }
                          disabled={!activeSerial || tapping}
                          className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                        >
                          <Crosshair className="h-3 w-3" />
                          Tap Center
                        </button>
                      </div>
                    </div>
                  )}

                  {inputMappings.length === 0 ? (
                    <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-400 dark:border-zinc-700">
                      Add detected OCR items or click <strong className="mx-1">Pick Point</strong> on the screen to build your touch input mapping list.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {inputMappings.map((m, idx) => (
                        <div
                          key={m.id}
                          className="space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-950/60"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-600 text-[10px] font-bold text-white">
                              {idx + 1}
                            </span>
                            <input
                              type="text"
                              value={m.label}
                              onChange={(e) =>
                                updateInputMappingLabel(m.id, e.target.value)
                              }
                              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium text-zinc-900 outline-none focus:border-purple-500 focus:bg-white dark:text-zinc-100 dark:focus:bg-zinc-900"
                            />
                            <button
                              type="button"
                              onClick={() => removeInputMapping(m.id)}
                              className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                              title="Remove mapping"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2 pl-6">
                            <span className="font-mono text-[10px] text-zinc-500">
                              ({m.x}, {m.y}) · ({m.normX}, {m.normY})
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopy(
                                    "adb tap",
                                    `adb shell input tap ${m.x} ${m.y}`,
                                  )
                                }
                                className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                              >
                                adb
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleTapCoords(m.x, m.y, m.label)
                                }
                                disabled={!activeSerial || tapping}
                                className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                              >
                                <Crosshair className="h-2.5 w-2.5" />
                                Tap
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
            <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>Node Details</span>
              {selectedNode && (
                <span className="font-mono text-[10px]">
                  id: {selectedNode.id} · area:{" "}
                  {Number.isFinite(nodeArea(selectedNode))
                    ? `${nodeArea(selectedNode).toLocaleString()} px²`
                    : "n/a"}
                </span>
              )}
            </div>

            {!selectedNode ? (
              <div className="flex flex-1 items-center justify-center p-6 text-xs text-zinc-400">
                Click a node on the screen or in the tree to inspect its attributes.
              </div>
            ) : (
              <div className="flex-1 space-y-3 overflow-auto p-3 text-xs">
                {/* Summary Header */}
                <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/60">
                  <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {shortClassName(selectedNode.className)}
                  </div>
                  <div className="mt-0.5 break-all font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    {selectedNode.className}
                  </div>
                  {selectedNode.bounds && (
                    <div className="mt-2 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-2 text-[11px] dark:border-zinc-800">
                      <div>
                        <span className="text-[10px] text-zinc-400">Size</span>
                        <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                          {selectedNode.bounds.width}×{selectedNode.bounds.height}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400">Center</span>
                        <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                          ({selectedNode.bounds.centerX}, {selectedNode.bounds.centerY})
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400">Origin</span>
                        <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                          ({selectedNode.bounds.left}, {selectedNode.bounds.top})
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy("resource-id", selectedNode.resourceId)
                    }
                    disabled={!selectedNode.resourceId}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Copy className="h-3 w-3" />
                    Copy resource-id
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy("bounds", selectedNode.boundsRaw)
                    }
                    disabled={!selectedNode.boundsRaw}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Copy className="h-3 w-3" />
                    Copy bounds
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy("XPath", selectedXPath)}
                    disabled={!selectedXPath}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Code2 className="h-3 w-3" />
                    Copy XPath
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleTapCenter()}
                    disabled={!activeSerial || !selectedNode.bounds || tapping}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-40"
                  >
                    {tapping ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Crosshair className="h-3 w-3" />
                    )}
                    Tap Center
                  </button>
                </div>

                {/* Boolean Flag Badges */}
                <div>
                  <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Flags
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {flags.map((f) => (
                      <span
                        key={f.label}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                          f.active
                            ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-400"
                            : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800/70 dark:text-zinc-500"
                        }`}
                      >
                        {f.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Attributes List */}
                <div>
                  <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Attributes
                  </span>
                  <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800/70 dark:border-zinc-800">
                    {[
                      { k: "resource-id", v: selectedNode.resourceId },
                      { k: "text", v: selectedNode.text },
                      { k: "content-desc", v: selectedNode.contentDesc },
                      { k: "class", v: selectedNode.className },
                      { k: "package", v: selectedNode.packageName },
                      { k: "bounds", v: selectedNode.boundsRaw },
                      { k: "index", v: String(selectedNode.index) },
                      { k: "xpath", v: selectedXPath },
                    ].map(({ k, v }) => (
                      <div
                        key={k}
                        className="flex items-start justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="shrink-0 font-mono text-zinc-400">
                          {k}
                        </span>
                        <span
                          className={`break-all text-right font-mono ${
                            v
                              ? "text-zinc-800 dark:text-zinc-200"
                              : "italic text-zinc-300 dark:text-zinc-600"
                          }`}
                        >
                          {v || "(empty)"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
              </>
            )}
          </div>
        </div>
      )}

      {snapshot && (
        <UiCodeGeneratorModal
          open={generatorOpen}
          snapshot={snapshot}
          activeSerial={activeSerial}
          onClose={() => setGeneratorOpen(false)}
        />
      )}
    </div>
  );
}
