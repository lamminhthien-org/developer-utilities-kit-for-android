import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Radio, StickyNote } from "lucide-react";
import { useUiJourneyStore } from "../../store/uiJourney";
import { HotspotOverlay } from "./HotspotOverlay";
import type { JourneyNode } from "./types";

const HANDLE_CLASS =
  "!h-2.5 !w-2.5 !border-2 !border-white !bg-emerald-500 dark:!border-zinc-900";
const BACK_HANDLE_CLASS =
  "!h-2.5 !w-2.5 !border-2 !border-white !bg-amber-500 dark:!border-zinc-900";

export const ScreenNode = memo(function ScreenNode({
  id,
  data,
  selected,
}: NodeProps<JourneyNode>) {
  const selectedNodeId = useUiJourneyStore((s) => s.selectedNodeId);
  const selectedEdgeId = useUiJourneyStore((s) => s.selectedEdgeId);
  const isSelected = Boolean(selected || selectedNodeId === id);

  const { snapshot, title, activity, note, isCurrent, hotspots } = data;
  const aspect =
    snapshot.screenWidth > 0 && snapshot.screenHeight > 0
      ? snapshot.screenWidth / snapshot.screenHeight
      : 9 / 19;

  return (
    <div
      className={`group relative w-[205px] overflow-hidden rounded-xl border-2 bg-white shadow-md transition-all dark:bg-zinc-900 ${
        isCurrent
          ? "border-emerald-500 shadow-emerald-500/20 ring-2 ring-emerald-500/25"
          : isSelected
            ? "border-sky-500 shadow-sky-500/20 ring-2 ring-sky-500/20"
            : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600"
      }`}
    >
      <Handle
        id="left-target"
        type="target"
        position={Position.Left}
        className={HANDLE_CLASS}
      />
      <Handle
        id="right-source"
        type="source"
        position={Position.Right}
        className={HANDLE_CLASS}
      />
      <Handle
        id="bottom-source"
        type="source"
        position={Position.Bottom}
        style={{ left: "65%" }}
        className={BACK_HANDLE_CLASS}
      />
      <Handle
        id="bottom-target"
        type="target"
        position={Position.Bottom}
        style={{ left: "35%" }}
        className={BACK_HANDLE_CLASS}
      />

      {/* Header */}
      <div
        className={`flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 ${
          isCurrent
            ? "border-emerald-500/25 bg-emerald-500/10"
            : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/60"
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
            {title}
          </div>
          {activity && (
            <div className="truncate font-mono text-[9px] text-zinc-500 dark:text-zinc-400">
              {activity.split(".").pop()}
            </div>
          )}
        </div>
        {isCurrent && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
            <Radio className="h-2.5 w-2.5 animate-pulse" />
            Live
          </span>
        )}
      </div>

      {/* Screenshot thumbnail with highlighted bounds + tap markers */}
      <div className="flex items-center justify-center bg-zinc-100 p-1.5 dark:bg-zinc-950">
        <div
          className="relative h-[235px] max-w-full overflow-hidden rounded-md bg-black shadow-sm"
          style={{ aspectRatio: `${aspect}` }}
        >
          <img
            src={snapshot.screenDataUrl}
            alt={title}
            draggable={false}
            className="block h-full w-full select-none object-contain"
          />
          {snapshot.screenWidth > 0 &&
            snapshot.screenHeight > 0 &&
            hotspots.length > 0 && (
              <svg
                viewBox={`0 0 ${snapshot.screenWidth} ${snapshot.screenHeight}`}
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <HotspotOverlay
                  hotspots={hotspots}
                  screenWidth={snapshot.screenWidth}
                  selectedEdgeId={selectedEdgeId}
                  compact
                />
              </svg>
            )}
        </div>
      </div>

      {/* Footer note / recorded tap badges */}
      {note ? (
        <div className="flex items-start gap-1.5 border-t border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-300">
          <StickyNote className="mt-0.5 h-3 w-3 shrink-0" />
          <p className="line-clamp-2 leading-snug">{note}</p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1 border-t border-zinc-200 px-2.5 py-1 text-[9px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
          <span>
            {snapshot.screenWidth}×{snapshot.screenHeight}
          </span>
          {hotspots.length > 0 ? (
            <div className="flex flex-wrap items-center justify-end gap-1">
              {hotspots.map((h) => (
                <span
                  key={h.edgeId}
                  className={`rounded-full px-1.5 py-0.2 font-semibold text-white ${
                    selectedEdgeId === h.edgeId ? "bg-sky-500" : "bg-emerald-600"
                  }`}
                >
                  #{h.stepNumber}
                </span>
              ))}
            </div>
          ) : (
            <span>0 taps</span>
          )}
        </div>
      )}
    </div>
  );
});
