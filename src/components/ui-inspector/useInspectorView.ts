import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { api } from "../../lib/tauri";
import type { InputMappingEntry, UiNode } from "../../lib/types";
import { useUiStore } from "../../store/ui";
import { useUiInspectorStore } from "../../store/uiInspector";
import {
  buildXPath,
  findSmallestNodeAtPoint,
  findSmallestOcrBoxAtPoint,
  flattenTree,
  getAncestorIds,
  matchesSearch,
  type FlatNode,
} from "./treeUtils";

export function useInspectorView(activeSerial: string | null) {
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

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredOcrId, setHoveredOcrId] = useState<string | null>(null);

  const treeItemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const svgRef = useRef<SVGSVGElement | null>(null);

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
  }, [activeSerial, setDebugFlags]);

  const { list: flatNodes, byId, parentMap } = useMemo(
    () => flattenTree(snapshot?.root ?? null),
    [snapshot?.root],
  );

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
    [parentMap, setExpandedIds, setSelectedId],
  );

  const isFiltering = search.trim().length > 0 || clickableOnly;

  const { matchedIds, visibleIds } = useMemo(() => {
    const matched = new Set<string>();
    const visible = new Set<string>();
    const q = search.trim();

    if (!isFiltering) {
      for (const { node } of flatNodes) visible.add(node.id);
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
    setExpandedIds(snapshot?.root ? new Set([snapshot.root.id]) : new Set());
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

  const getDeviceCoordsFromEvent = (
    e: ReactMouseEvent<SVGSVGElement>,
  ): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg || !snapshot) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * snapshot.screenWidth,
      y: ((e.clientY - rect.top) / rect.height) * snapshot.screenHeight,
    };
  };

  const handleCanvasMouseMove = (e: ReactMouseEvent<SVGSVGElement>) => {
    const pt = getDeviceCoordsFromEvent(e);
    if (!pt) return;
    if (inspectorMode === "ocr") {
      setHoveredId(null);
      const hit = findSmallestOcrBoxAtPoint(ocrResult?.boxes ?? [], pt.x, pt.y);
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
      const hit = findSmallestOcrBoxAtPoint(ocrResult?.boxes ?? [], pt.x, pt.y);
      if (hit) setSelectedOcrId(hit.id);
      return;
    }

    const hit = findSmallestNodeAtPoint(flatNodes, pt.x, pt.y);
    if (hit) selectNode(hit.id, true);
  };

  return {
    snapshot,
    setSnapshot,
    debugFlags,
    setDebugFlags,
    selectedId,
    setSelectedId,
    expandedIds,
    setExpandedIds,
    showOverlayBoxes,
    setShowOverlayBoxes,
    search,
    setSearch,
    clickableOnly,
    setClickableOnly,
    inspectorMode,
    setInspectorMode,
    ocrModel,
    setOcrModel,
    ocrResult,
    setOcrResult,
    selectedOcrId,
    setSelectedOcrId,
    ocrSearch,
    setOcrSearch,
    pickPointMode,
    setPickPointMode,
    inputMappings,
    addInputMapping,
    updateInputMappingLabel,
    removeInputMapping,
    clearInputMappings,
    hoveredId,
    setHoveredId,
    hoveredOcrId,
    setHoveredOcrId,
    treeItemRefs,
    svgRef,
    flatNodes,
    isFiltering,
    matchedIds,
    visibleTreeRows,
    selectedNode,
    hoveredNode,
    selectedXPath,
    filteredOcrBoxes,
    selectedOcrBox,
    hoveredOcrBox,
    selectNode,
    toggleExpand,
    handleExpandAll,
    handleCollapseAll,
    handleCanvasMouseMove,
    handleCanvasClick,
  };
}
