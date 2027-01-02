import {
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Eye, EyeOff, Loader2, MousePointerClick } from "lucide-react";
import type { UiNode } from "../../lib/types";
import { useUiJourneyStore } from "../../store/uiJourney";
import {
  findSmallestNodeAtPoint,
  flattenTree,
  shortClassName,
  shortResourceId,
} from "../ui-inspector/treeUtils";
import { RecorderControls } from "./RecorderControls";
import { RecorderSvgOverlay } from "./RecorderSvgOverlay";
import { extractElementMeta, resolveSemanticNode } from "./journeyUtils";
import type {
  JourneyElementMeta,
  JourneyNode,
  JourneyScrollData,
  ScrollDirection,
} from "./types";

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
  onScroll: (scroll: JourneyScrollData, note?: string) => Promise<boolean>;
  onBack: (note?: string) => Promise<boolean>;
  onHome: (note?: string) => Promise<boolean>;
  onRefresh: () => void;
  onSelectStackNode: (nodeId: string) => void;
}

interface DevicePoint {
  x: number;
  y: number;
  normX: number;
  normY: number;
  clientX: number;
  clientY: number;
}

function classifySwipeDirection(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): ScrollDirection {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy < 0 ? "down" : "up";
  }
  return dx < 0 ? "left" : "right";
}

export function LiveScreenRecorder({
  activeSerial,
  currentNode,
  navigationStack,
  nodes,
  busyLabel,
  onTap,
  onScroll,
  onBack,
  onHome,
  onRefresh,
  onSelectStackNode,
}: LiveScreenRecorderProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragStartRef = useRef<DevicePoint | null>(null);
  const selectedEdgeId = useUiJourneyStore((s) => s.selectedEdgeId);

  const [hoveredNode, setHoveredNode] = useState<UiNode | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [dragVector, setDragVector] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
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

  const getDeviceCoords = (
    e: ReactMouseEvent<SVGSVGElement>,
  ): DevicePoint | null => {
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
      clientX: e.clientX,
      clientY: e.clientY,
    };
  };

  const handleMouseDown = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (busyLabel || !activeSerial || e.button !== 0) return;
    const pt = getDeviceCoords(e);
    if (!pt) return;
    dragStartRef.current = pt;
    setDragVector(null);
  };

  const handleMouseMove = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (busyLabel) return;
    const pt = getDeviceCoords(e);
    if (!pt) return;
    setCursorCoords({ x: pt.x, y: pt.y });
    const start = dragStartRef.current;
    if (start) {
      const dist = Math.hypot(
        pt.clientX - start.clientX,
        pt.clientY - start.clientY,
      );
      if (dist >= 14) {
        setDragVector({ x1: start.x, y1: start.y, x2: pt.x, y2: pt.y });
        setHoveredNode(null);
        return;
      }
    }
    setHoveredNode(findSmallestNodeAtPoint(flatNodes, pt.x, pt.y));
  };

  const handleMouseUp = async (e: ReactMouseEvent<SVGSVGElement>) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    setDragVector(null);
    if (!start || busyLabel || !activeSerial) return;
    const end = getDeviceCoords(e) ?? start;
    const clientDist = Math.hypot(
      end.clientX - start.clientX,
      end.clientY - start.clientY,
    );

    if (clientDist >= 18) {
      const scroll: JourneyScrollData = {
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
        durationMs: 350,
        direction: classifySwipeDirection(start.x, start.y, end.x, end.y),
      };
      const ok = await onScroll(scroll, nextNote);
      if (ok && nextNote) setNextNote("");
      return;
    }

    setLastTapPoint({ x: end.x, y: end.y });
    const hit = resolveSemanticNode(
      findSmallestNodeAtPoint(flatNodes, end.x, end.y),
      nodeById,
      parentMap,
    );
    const meta = extractElementMeta(hit, nodeById, parentMap);
    const ok = await onTap(end.x, end.y, end.normX, end.normY, meta, nextNote);
    setLastTapPoint(null);
    if (ok && nextNote) setNextNote("");
  };

  const handleQuickScroll = async (
    dir: Exclude<ScrollDirection, "custom">,
  ) => {
    if (!snapshot) return;
    const w = snapshot.screenWidth || 1080;
    const h = snapshot.screenHeight || 2400;
    const cx = Math.round(w * 0.5);
    const cy = Math.round(h * 0.5);
    const coords =
      dir === "down"
        ? { x1: cx, y1: Math.round(h * 0.74), x2: cx, y2: Math.round(h * 0.28) }
        : dir === "up"
          ? { x1: cx, y1: Math.round(h * 0.28), x2: cx, y2: Math.round(h * 0.74) }
          : dir === "left"
            ? { x1: Math.round(w * 0.8), y1: cy, x2: Math.round(w * 0.2), y2: cy }
            : { x1: Math.round(w * 0.2), y1: cy, x2: Math.round(w * 0.8), y2: cy };
    const ok = await onScroll(
      { ...coords, durationMs: 350, direction: dir },
      nextNote,
    );
    if (ok && nextNote) setNextNote("");
  };

  if (!currentNode || !snapshot) return null;

  return (
    <div className="flex h-full w-[310px] shrink-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <MousePointerClick className="h-3.5 w-3.5 text-emerald-500" />
            <span className="truncate">{currentNode.data.title}</span>
          </div>
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Click to tap · Drag to scroll / swipe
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
            <RecorderSvgOverlay
              svgRef={svgRef}
              screenWidth={snapshot.screenWidth}
              screenHeight={snapshot.screenHeight}
              showBoxes={showBoxes}
              flatNodes={flatNodes}
              hotspots={currentNode.data.hotspots}
              selectedEdgeId={selectedEdgeId}
              hoveredNode={hoveredNode}
              dragVector={dragVector}
              lastTapPoint={lastTapPoint}
              busy={Boolean(busyLabel)}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={(e) => void handleMouseUp(e)}
              onMouseLeave={() => {
                dragStartRef.current = null;
                setDragVector(null);
                setHoveredNode(null);
                setCursorCoords(null);
              }}
            />
          )}
        </div>

        {busyLabel && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-lg bg-zinc-900/90 px-3 py-2 text-[11px] font-medium text-white shadow-lg ring-1 ring-emerald-500/40 backdrop-blur-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            <span className="truncate">{busyLabel}</span>
          </div>
        )}

        {!busyLabel && (dragVector || hoveredNode || cursorCoords) && (
          <div className="pointer-events-none absolute bottom-2 left-2 right-2 truncate rounded-md bg-zinc-900/90 px-2 py-1 font-mono text-[10px] text-zinc-100 shadow">
            {dragVector ? (
              <span className="text-cyan-300">
                Swipe ({dragVector.x1}, {dragVector.y1}) → ({dragVector.x2},{" "}
                {dragVector.y2})
              </span>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}
      </div>

      <RecorderControls
        disabled={Boolean(busyLabel) || !activeSerial}
        nextNote={nextNote}
        onChangeNote={setNextNote}
        onQuickScroll={(dir) => void handleQuickScroll(dir)}
        onBack={() =>
          void onBack(nextNote).then((ok) => {
            if (ok && nextNote) setNextNote("");
          })
        }
        onHome={() =>
          void onHome(nextNote).then((ok) => {
            if (ok && nextNote) setNextNote("");
          })
        }
        onRefresh={onRefresh}
      />
    </div>
  );
}
