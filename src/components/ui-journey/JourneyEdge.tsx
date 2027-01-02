import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";
import {
  ArrowUpDown,
  CornerDownLeft,
  Home,
  Link2,
  MousePointerClick,
  StickyNote,
} from "lucide-react";
import { useUiJourneyStore } from "../../store/uiJourney";
import { shortClassName } from "../ui-inspector/treeUtils";
import { getActionColor } from "./journeyTransition";
import type { JourneyEdge as JourneyEdgeType } from "./types";

export const JourneyEdge = memo(function JourneyEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
}: EdgeProps<JourneyEdgeType>) {
  const selectedEdgeId = useUiJourneyStore((s) => s.selectedEdgeId);
  const edges = useUiJourneyStore((s) => s.edges);
  const isSelected = Boolean(selected || selectedEdgeId === id);

  const actionType = data?.actionType ?? "tap";
  const isBack = actionType === "back";
  const isHome = actionType === "home";
  const isScroll = actionType === "scroll";
  const isManual = actionType === "manual";
  const isSelfLoop = source === target;

  // Compute sibling index among parallel edges sharing the same (source, target)
  const siblings = edges.filter(
    (e) => e.source === source && e.target === target,
  );
  const siblingIdx = Math.max(
    0,
    siblings.findIndex((e) => e.id === id),
  );
  const siblingOffset =
    siblings.length > 1 ? siblingIdx - (siblings.length - 1) / 2 : 0;

  let edgePath = "";
  let labelX = 0;
  let labelY = 0;

  if (isSelfLoop) {
    // Loop cleanly underneath the ScreenNode card
    const drop = 72 + siblingIdx * 42;
    const spread = 64 + siblingIdx * 18;
    edgePath = `M ${sourceX} ${sourceY} C ${sourceX + spread} ${sourceY + drop}, ${targetX - spread} ${targetY + drop}, ${targetX} ${targetY}`;
    labelX = (sourceX + targetX) / 2;
    labelY = Math.max(sourceY, targetY) + drop * 0.78;
  } else if (siblingOffset !== 0) {
    // Fan out parallel edges smoothly with quadratic offset
    const midX = (sourceX + targetX) / 2;
    const midY = (sourceY + targetY) / 2;
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const len = Math.hypot(dx, dy) || 1;
    const offsetDist = siblingOffset * 68;
    const ctrlX = midX + (-dy / len) * offsetDist;
    const ctrlY = midY + (dx / len) * offsetDist;
    edgePath = `M ${sourceX} ${sourceY} Q ${ctrlX} ${ctrlY} ${targetX} ${targetY}`;
    labelX = 0.25 * sourceX + 0.5 * ctrlX + 0.25 * targetX;
    labelY = 0.25 * sourceY + 0.5 * ctrlY + 0.25 * targetY;
  } else {
    const [path, lx, ly] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      curvature: isBack ? 0.45 : 0.25,
    });
    edgePath = path;
    labelX = lx;
    labelY = ly;
  }

  const strokeColor = isSelected ? "#0ea5e9" : getActionColor(actionType);
  const classTag = data?.elementMeta?.className
    ? shortClassName(data.elementMeta.className)
    : null;
  const coordsText = data?.scroll
    ? `(${data.scroll.x1},${data.scroll.y1}) → (${data.scroll.x2},${data.scroll.y2})`
    : data?.x !== undefined && data?.y !== undefined
      ? classTag
        ? `${classTag} · (${data.x}, ${data.y})`
        : `(${data.x}, ${data.y})`
      : null;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth: isSelected ? 3 : 2,
          strokeDasharray: isBack || isHome ? "6 4" : undefined,
        }}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: "all",
            zIndex: isSelected ? 20 : 1,
          }}
          className="nodrag nopan"
          onClick={(e) => {
            e.stopPropagation();
            useUiJourneyStore.getState().selectEdge(id);
          }}
        >
          <div
            className={`flex max-w-[205px] cursor-pointer flex-col gap-0.5 rounded-lg border px-2 py-1 text-[10px] shadow-sm backdrop-blur-sm transition-all ${
              isSelected
                ? "border-sky-500 bg-sky-50/95 text-sky-900 ring-2 ring-sky-500/25 dark:bg-sky-950/95 dark:text-sky-100"
                : isBack
                  ? "border-amber-500/40 bg-amber-50/95 text-amber-900 hover:border-amber-500 dark:bg-zinc-900/95 dark:text-amber-300"
                  : isHome
                    ? "border-violet-500/40 bg-violet-50/95 text-violet-900 hover:border-violet-500 dark:bg-zinc-900/95 dark:text-violet-300"
                    : isScroll
                      ? "border-cyan-500/40 bg-cyan-50/95 text-cyan-900 hover:border-cyan-500 dark:bg-zinc-900/95 dark:text-cyan-300"
                      : isManual
                        ? "border-sky-500/40 bg-sky-50/95 text-sky-900 hover:border-sky-500 dark:bg-zinc-900/95 dark:text-sky-300"
                        : "border-emerald-500/40 bg-white/95 text-zinc-800 hover:border-emerald-500 dark:bg-zinc-900/95 dark:text-zinc-100"
            }`}
          >
            <div className="flex items-center gap-1 font-medium">
              <span
                className={`inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ${
                  isBack
                    ? "bg-amber-500"
                    : isHome
                      ? "bg-violet-500"
                      : isScroll
                        ? "bg-cyan-600"
                        : isManual
                          ? "bg-sky-500"
                          : "bg-emerald-600"
                }`}
              >
                {data?.stepNumber ?? "?"}
              </span>
              {isBack ? (
                <CornerDownLeft className="h-3 w-3 shrink-0 text-amber-500" />
              ) : isHome ? (
                <Home className="h-3 w-3 shrink-0 text-violet-500" />
              ) : isScroll ? (
                <ArrowUpDown className="h-3 w-3 shrink-0 text-cyan-500" />
              ) : isManual ? (
                <Link2 className="h-3 w-3 shrink-0 text-sky-500" />
              ) : (
                <MousePointerClick className="h-3 w-3 shrink-0 text-emerald-500" />
              )}
              <span className="truncate">{data?.label || "Action"}</span>
            </div>

            {coordsText && (
              <div className="truncate font-mono text-[9px] text-zinc-500 dark:text-zinc-400">
                {coordsText}
              </div>
            )}

            {data?.note && (
              <div className="flex items-start gap-1 border-t border-zinc-200/80 pt-0.5 text-[9px] text-amber-700 dark:border-zinc-700/80 dark:text-amber-300">
                <StickyNote className="mt-0.5 h-2.5 w-2.5 shrink-0" />
                <span className="line-clamp-2 leading-tight">{data.note}</span>
              </div>
            )}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
