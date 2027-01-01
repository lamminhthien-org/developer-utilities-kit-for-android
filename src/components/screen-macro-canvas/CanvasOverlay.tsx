import type { MacroAction } from "../../lib/types";
import type { CanvasToolMode } from "../ScreenMacroCanvas";

interface Point {
  x: number;
  y: number;
}

interface CanvasOverlayProps {
  width: number;
  height: number;
  actions: MacroAction[];
  toolMode: CanvasToolMode;
  hoveredIndex: number | null;
  playingStepIndex: number | null;
  selectedPoint: Point | null;
  hoverPoint: Point | null;
  dragStart: Point | null;
  dragCurrent: Point | null;
}

export function CanvasOverlay({
  width,
  height,
  actions,
  toolMode,
  hoveredIndex,
  playingStepIndex,
  selectedPoint,
  hoverPoint,
  dragStart,
  dragCurrent,
}: CanvasOverlayProps) {
  const toPct = (pt: Point) => ({
    x: (pt.x / width) * 100,
    y: (pt.y / height) * 100,
  });

  const isHighlighted = (idx: number) =>
    hoveredIndex === idx || playingStepIndex === idx;

  return (
    <>
      {/* SVG Step Overlay */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <marker
            id="macro-arrow-amber"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#f59e0b" />
          </marker>
          <marker
            id="macro-arrow-cyan"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#22d3ee" />
          </marker>
        </defs>

        {/* Existing swipe paths */}
        {actions.map((action, idx) => {
          if (action.type !== "swipe") return null;
          const hi = isHighlighted(idx);
          const strokeW = Math.max(4, Math.round(width / (hi ? 95 : 135)));
          return (
            <g key={`swipe-${idx}`} opacity={hi ? 1 : 0.85}>
              <line
                x1={action.x1}
                y1={action.y1}
                x2={action.x2}
                y2={action.y2}
                stroke={hi ? "#22d3ee" : "#f59e0b"}
                strokeWidth={strokeW}
                strokeLinecap="round"
                markerEnd={
                  hi ? "url(#macro-arrow-cyan)" : "url(#macro-arrow-amber)"
                }
              />
              <circle
                cx={action.x1}
                cy={action.y1}
                r={Math.max(10, Math.round(width / 60))}
                fill={hi ? "#06b6d4" : "#f59e0b"}
                stroke="#ffffff"
                strokeWidth={Math.max(2, Math.round(width / 260))}
              />
            </g>
          );
        })}

        {/* Live swipe drag line */}
        {dragStart && dragCurrent && (
          <g>
            <line
              x1={dragStart.x}
              y1={dragStart.y}
              x2={dragCurrent.x}
              y2={dragCurrent.y}
              stroke="#22d3ee"
              strokeWidth={Math.max(6, Math.round(width / 100))}
              strokeDasharray="18 12"
              strokeLinecap="round"
              markerEnd="url(#macro-arrow-cyan)"
            />
            <circle
              cx={dragStart.x}
              cy={dragStart.y}
              r={Math.max(12, Math.round(width / 50))}
              fill="#06b6d4"
              stroke="#ffffff"
              strokeWidth={3}
            />
          </g>
        )}
      </svg>

      {/* HTML Badges for crisp text at any aspect ratio */}
      {actions.map((action, idx) => {
        const hi = isHighlighted(idx);
        if (action.type === "tap") {
          const p = toPct({ x: action.x, y: action.y });
          return (
            <div
              key={`tap-badge-${idx}`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border-2 border-white font-mono text-[10px] font-bold text-white shadow-md transition-transform ${
                hi
                  ? "z-20 h-7 w-7 scale-110 bg-cyan-500 ring-4 ring-cyan-400/40"
                  : "z-10 h-5 w-5 bg-emerald-500/90"
              }`}
            >
              {idx + 1}
            </div>
          );
        }
        if (action.type === "swipe") {
          const p = toPct({ x: action.x1, y: action.y1 });
          return (
            <div
              key={`swipe-badge-${idx}`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border-2 border-white font-mono text-[10px] font-bold text-white shadow-md transition-transform ${
                hi
                  ? "z-20 h-7 w-7 scale-110 bg-cyan-500 ring-4 ring-cyan-400/40"
                  : "z-10 h-5 w-5 bg-amber-500/95"
              }`}
            >
              {idx + 1}
            </div>
          );
        }
        return null;
      })}

      {/* Selected reticle for Spam Tap mode */}
      {toolMode === "spam" &&
        selectedPoint &&
        (() => {
          const p = toPct(selectedPoint);
          return (
            <div
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-rose-400 bg-rose-500/25 shadow-lg ring-4 ring-rose-500/20">
                <div className="h-2 w-2 rounded-full bg-rose-400" />
              </div>
            </div>
          );
        })()}

      {/* Live coordinate pill */}
      {hoverPoint && (
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur-sm">
          {hoverPoint.x}, {hoverPoint.y}
          {dragStart && dragCurrent && (
            <span className="ml-1.5 text-cyan-300">
              → {dragCurrent.x}, {dragCurrent.y}
            </span>
          )}
        </div>
      )}
    </>
  );
}
