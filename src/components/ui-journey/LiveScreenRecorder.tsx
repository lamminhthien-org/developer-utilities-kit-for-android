import {
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  CornerDownLeft,
  Eye,
  EyeOff,
  Home,
  Loader2,
  MousePointerClick,
  RefreshCw,
  StickyNote,
} from "lucide-react";
import type { UiNode } from "../../lib/types";
import {
  findSmallestNodeAtPoint,
  flattenTree,
  shortClassName,
  shortResourceId,
} from "../ui-inspector/treeUtils";
import { useUiJourneyStore } from "../../store/uiJourney";
import { HotspotOverlay } from "./HotspotOverlay";
import { extractElementMeta, resolveSemanticNode } from "./journeyUtils";
import type { JourneyElementMeta, JourneyNode } from "./types";

interface LiveScreenRecorderProps {
  activeSerial: string | null;
  currentNode: JourneyNode | null;
  navigationStack: string[];
  nodes: JourneyNode[];
  busyLabel: string | null;
  onTap: (
    x: number,
    y: number,
    normX: number,
    normY: number,
    elementMeta: JourneyElementMeta | null,
    note?: string,
  ) => Promise<boolean>;
  onBack: (note?: string) => Promise<boolean>;
  onHome: (note?: string) => Promise<boolean>;
  onRefresh: () => void;
  onSelectStackNode: (nodeId: string) => void;
}

export function LiveScreenRecorder({
  activeSerial,
  currentNode,
  navigationStack,
  nodes,
  busyLabel,
  onTap,
  onBack,
  onHome,
  onRefresh,
  onSelectStackNode,
}: LiveScreenRecorderProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const selectedEdgeId = useUiJourneyStore((s) => s.selectedEdgeId);
  const [hoveredNode, setHoveredNode] = useState<UiNode | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [lastTapPoint, setLastTapPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [showBoxes, setShowBoxes] = useState(true);
  const [nextNote, setNextNote] = useState("");

  const snapshot = currentNode?.data.snapshot ?? null;
  const { list: flatNodes, byId: nodeById, parentMap } = useMemo(
    () => flattenTree(snapshot?.root ?? null),
    [snapshot?.root],
  );

  const nodeTitleMap = useMemo(
    () => new Map(nodes.map((n) => [n.id, n.data.title])),
    [nodes],
  );

  const getDeviceCoords = (e: ReactMouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || !snapshot || snapshot.screenWidth <= 0 || snapshot.screenHeight <= 0) {
      return null;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const normX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const normY = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return {
      x: Math.round(normX * snapshot.screenWidth),
      y: Math.round(normY * snapshot.screenHeight),
      normX: Number(normX.toFixed(4)),
      normY: Number(normY.toFixed(4)),
    };
  };

  const handleMouseMove = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (busyLabel) return;
    const pt = getDeviceCoords(e);
    if (!pt) return;
    setCursorCoords({ x: pt.x, y: pt.y });
    setHoveredNode(findSmallestNodeAtPoint(flatNodes, pt.x, pt.y));
  };

  const handleClick = async (e: ReactMouseEvent<SVGSVGElement>) => {
    if (busyLabel || !activeSerial) return;
    const pt = getDeviceCoords(e);
    if (!pt) return;
    setLastTapPoint({ x: pt.x, y: pt.y });
    const hit = resolveSemanticNode(
      findSmallestNodeAtPoint(flatNodes, pt.x, pt.y),
      nodeById,
      parentMap,
    );
    const meta = extractElementMeta(hit, nodeById, parentMap);
    const ok = await onTap(pt.x, pt.y, pt.normX, pt.normY, meta, nextNote);
    setLastTapPoint(null);
    if (ok && nextNote) {
      setNextNote("");
    }
  };

  const handlePressBack = async () => {
    const ok = await onBack(nextNote);
    if (ok && nextNote) setNextNote("");
  };

  const handlePressHome = async () => {
    const ok = await onHome(nextNote);
    if (ok && nextNote) setNextNote("");
  };

  if (!currentNode || !snapshot) return null;

  return (
    <div className="flex h-full w-[310px] shrink-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <MousePointerClick className="h-3.5 w-3.5 text-emerald-500" />
            <span className="truncate">{currentNode.data.title}</span>
          </div>
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Click any button to tap &amp; draw next arrow
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBoxes((v) => !v)}
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          title="Toggle clickable element boxes"
        >
          {showBoxes ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
        </button>
      </div>

      {/* Navigation Stack Breadcrumb */}
      {navigationStack.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 bg-zinc-50/80 px-2.5 py-1.5 text-[10px] dark:border-zinc-800 dark:bg-zinc-950/50">
          {navigationStack.map((id, idx) => {
            const isLast = idx === navigationStack.length - 1;
            return (
              <div key={`${id}-${idx}`} className="flex shrink-0 items-center gap-1">
                {idx > 0 && <span className="text-zinc-400">›</span>}
                <button
                  type="button"
                  onClick={() => onSelectStackNode(id)}
                  className={`max-w-[90px] truncate rounded px-1.5 py-0.5 font-medium transition-colors ${
                    isLast
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  }`}
                >
                  {nodeTitleMap.get(id) ?? id}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Screen Canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-zinc-100 p-2.5 dark:bg-zinc-950/90">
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
            alt={currentNode.data.title}
            draggable={false}
            className="block h-full w-full select-none object-contain"
          />
          {snapshot.screenWidth > 0 && snapshot.screenHeight > 0 && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${snapshot.screenWidth} ${snapshot.screenHeight}`}
              onMouseMove={handleMouseMove}
              onMouseLeave={() => {
                setHoveredNode(null);
                setCursorCoords(null);
              }}
              onClick={(e) => void handleClick(e)}
              className={`absolute inset-0 h-full w-full ${
                busyLabel ? "cursor-wait" : "cursor-crosshair"
              }`}
            >
              {showBoxes &&
                flatNodes.map(({ node }) => {
                  const b = node.bounds;
                  if (!b || b.width <= 0 || b.height <= 0 || !node.clickable) {
                    return null;
                  }
                  if (hoveredNode && node.id === hoveredNode.id) return null;
                  return (
                    <rect
                      key={node.id}
                      x={b.left}
                      y={b.top}
                      width={b.width}
                      height={b.height}
                      fill="transparent"
                      stroke="rgba(16, 185, 129, 0.4)"
                      strokeWidth={Math.max(1.5, snapshot.screenWidth / 600)}
                    />
                  );
                })}

              {/* Existing recorded hotspots on this screen */}
              <HotspotOverlay
                hotspots={currentNode.data.hotspots}
                screenWidth={snapshot.screenWidth}
                selectedEdgeId={selectedEdgeId}
              />

              {/* Active tap ripple indicator */}
              {lastTapPoint && (
                <g>
                  <circle
                    cx={lastTapPoint.x}
                    cy={lastTapPoint.y}
                    r={Math.max(36, snapshot.screenWidth / 22)}
                    fill="rgba(16, 185, 129, 0.28)"
                    stroke="#10b981"
                    strokeWidth={Math.max(4, snapshot.screenWidth / 220)}
                  />
                  <circle
                    cx={lastTapPoint.x}
                    cy={lastTapPoint.y}
                    r={Math.max(12, snapshot.screenWidth / 65)}
                    fill="#10b981"
                    stroke="#ffffff"
                    strokeWidth={Math.max(3, snapshot.screenWidth / 300)}
                  />
                </g>
              )}

              {/* Hovered element highlight */}
              {hoveredNode?.bounds && (
                <rect
                  x={hoveredNode.bounds.left}
                  y={hoveredNode.bounds.top}
                  width={hoveredNode.bounds.width}
                  height={hoveredNode.bounds.height}
                  fill="rgba(14, 165, 233, 0.2)"
                  stroke="#0ea5e9"
                  strokeWidth={Math.max(3, snapshot.screenWidth / 280)}
                />
              )}
            </svg>
          )}
        </div>

        {/* Busy overlay */}
        {busyLabel && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-lg bg-zinc-900/90 px-3 py-2 text-[11px] font-medium text-white shadow-lg ring-1 ring-emerald-500/40 backdrop-blur-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            <span className="truncate">{busyLabel}</span>
          </div>
        )}

        {/* Hover tooltip */}
        {!busyLabel && (hoveredNode || cursorCoords) && (
          <div className="pointer-events-none absolute bottom-2 left-2 right-2 truncate rounded-md bg-zinc-900/90 px-2 py-1 font-mono text-[10px] text-zinc-100 shadow">
            {hoveredNode && (
              <>
                <span className="text-sky-400">
                  {shortClassName(hoveredNode.className)}
                </span>
                {hoveredNode.text && (
                  <span className="ml-1.5 text-emerald-300">
                    &ldquo;{hoveredNode.text}&rdquo;
                  </span>
                )}
                {!hoveredNode.text && hoveredNode.resourceId && (
                  <span className="ml-1.5 text-emerald-300">
                    #{shortResourceId(hoveredNode.resourceId)}
                  </span>
                )}
              </>
            )}
            {cursorCoords && (
              <span className="ml-1.5 text-zinc-400">
                ({cursorCoords.x}, {cursorCoords.y})
              </span>
            )}
          </div>
        )}
      </div>

      {/* Next-step note input + Hardware Navigation Controls */}
      <div className="space-y-2 border-t border-zinc-200 p-2.5 dark:border-zinc-800">
        <div className="relative">
          <StickyNote className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-amber-500" />
          <input
            type="text"
            value={nextNote}
            onChange={(e) => setNextNote(e.target.value)}
            placeholder="Optional note for next tap / Back…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-7 pr-2.5 text-[11px] text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={Boolean(busyLabel) || !activeSerial}
            onClick={() => void handlePressBack()}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 disabled:opacity-45 dark:text-amber-400"
            title="Send Android Back (KEYCODE_BACK) & return to previous screen node"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <button
            type="button"
            disabled={Boolean(busyLabel) || !activeSerial}
            onClick={() => void handlePressHome()}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            title="Send Android Home (KEYCODE_HOME)"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </button>

          <button
            type="button"
            disabled={Boolean(busyLabel) || !activeSerial}
            onClick={onRefresh}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            title="Re-capture current device screen without adding a step"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}
