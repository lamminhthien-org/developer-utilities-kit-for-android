import type { MouseEvent as ReactMouseEvent, RefObject } from "react";
import type { UiNode } from "../../lib/types";
import type { FlatNode } from "../ui-inspector/treeUtils";
import { HotspotOverlay } from "./HotspotOverlay";
import type { JourneyHotspot } from "./types";

interface RecorderSvgOverlayProps {
  svgRef: RefObject<SVGSVGElement>;
  screenWidth: number;
  screenHeight: number;
  showBoxes: boolean;
  flatNodes: FlatNode[];
  hotspots: JourneyHotspot[];
  selectedEdgeId: string | null;
  hoveredNode: UiNode | null;
  dragVector: { x1: number; y1: number; x2: number; y2: number } | null;
  lastTapPoint: { x: number; y: number } | null;
  busy: boolean;
  onMouseDown: (e: ReactMouseEvent<SVGSVGElement>) => void;
  onMouseMove: (e: ReactMouseEvent<SVGSVGElement>) => void;
  onMouseUp: (e: ReactMouseEvent<SVGSVGElement>) => void;
  onMouseLeave: () => void;
}

export function RecorderSvgOverlay({
  svgRef,
  screenWidth,
  screenHeight,
  showBoxes,
  flatNodes,
  hotspots,
  selectedEdgeId,
  hoveredNode,
  dragVector,
  lastTapPoint,
  busy,
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onMouseLeave,
}: RecorderSvgOverlayProps) {
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${screenWidth} ${screenHeight}`}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseLeave}
      className={`absolute inset-0 h-full w-full select-none ${
        busy ? "cursor-wait" : "cursor-crosshair"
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
              strokeWidth={Math.max(1.5, screenWidth / 600)}
            />
          );
        })}

      <HotspotOverlay
        hotspots={hotspots}
        screenWidth={screenWidth}
        selectedEdgeId={selectedEdgeId}
      />

      {dragVector && (
        <g>
          <line
            x1={dragVector.x1}
            y1={dragVector.y1}
            x2={dragVector.x2}
            y2={dragVector.y2}
            stroke="#06b6d4"
            strokeWidth={Math.max(6, screenWidth / 150)}
            strokeDasharray="16 10"
            strokeLinecap="round"
          />
          <circle
            cx={dragVector.x1}
            cy={dragVector.y1}
            r={Math.max(14, screenWidth / 60)}
            fill="#06b6d4"
            stroke="#ffffff"
            strokeWidth={3}
          />
          <circle
            cx={dragVector.x2}
            cy={dragVector.y2}
            r={Math.max(18, screenWidth / 48)}
            fill="rgba(6, 182, 212, 0.35)"
            stroke="#06b6d4"
            strokeWidth={4}
          />
        </g>
      )}

      {lastTapPoint && (
        <g>
          <circle
            cx={lastTapPoint.x}
            cy={lastTapPoint.y}
            r={Math.max(36, screenWidth / 22)}
            fill="rgba(16, 185, 129, 0.28)"
            stroke="#10b981"
            strokeWidth={Math.max(4, screenWidth / 220)}
          />
          <circle
            cx={lastTapPoint.x}
            cy={lastTapPoint.y}
            r={Math.max(12, screenWidth / 65)}
            fill="#10b981"
            stroke="#ffffff"
            strokeWidth={Math.max(3, screenWidth / 300)}
          />
        </g>
      )}

      {hoveredNode?.bounds && (
        <rect
          x={hoveredNode.bounds.left}
          y={hoveredNode.bounds.top}
          width={hoveredNode.bounds.width}
          height={hoveredNode.bounds.height}
          fill="rgba(14, 165, 233, 0.2)"
          stroke="#0ea5e9"
          strokeWidth={Math.max(3, screenWidth / 280)}
        />
      )}
    </svg>
  );
}
