import type { MouseEvent as ReactMouseEvent, RefObject } from "react";
import { Eye, EyeOff, Smartphone } from "lucide-react";
import type {
  InputMappingEntry,
  OcrDetectionResult,
  OcrTextBox,
  UiNode,
  UiSnapshot,
} from "../../lib/types";
import type { InspectorMode } from "../../store/uiInspector";
import {
  shortClassName,
  shortResourceId,
  type FlatNode,
} from "./treeUtils";

interface ScreenCanvasPanelProps {
  snapshot: UiSnapshot;
  inspectorMode: InspectorMode;
  showOverlayBoxes: boolean;
  pickPointMode: boolean;
  flatNodes: FlatNode[];
  selectedId: string | null;
  hoveredId: string | null;
  selectedNode: UiNode | null;
  hoveredNode: UiNode | null;
  ocrResult: OcrDetectionResult | null;
  selectedOcrId: string | null;
  hoveredOcrId: string | null;
  hoveredOcrBox: OcrTextBox | null;
  inputMappings: InputMappingEntry[];
  svgRef: RefObject<SVGSVGElement>;
  onToggleOverlayBoxes: () => void;
  onMouseMove: (e: ReactMouseEvent<SVGSVGElement>) => void;
  onMouseLeave: () => void;
  onClick: (e: ReactMouseEvent<SVGSVGElement>) => void;
}

export function ScreenCanvasPanel({
  snapshot,
  inspectorMode,
  showOverlayBoxes,
  pickPointMode,
  flatNodes,
  selectedId,
  hoveredId,
  selectedNode,
  hoveredNode,
  ocrResult,
  selectedOcrId,
  hoveredOcrId,
  hoveredOcrBox,
  inputMappings,
  svgRef,
  onToggleOverlayBoxes,
  onMouseMove,
  onMouseLeave,
  onClick,
}: ScreenCanvasPanelProps) {
  return (
    <div className="flex min-h-[360px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span className="flex items-center gap-1.5">
          <Smartphone className="h-3.5 w-3.5" />
          {snapshot.screenWidth}×{snapshot.screenHeight}
        </span>
        <button
          type="button"
          onClick={onToggleOverlayBoxes}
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
              onMouseMove={onMouseMove}
              onMouseLeave={onMouseLeave}
              onClick={onClick}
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
                      strokeWidth={Math.max(1, snapshot.screenWidth / 700)}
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
                          strokeWidth={Math.max(2, snapshot.screenWidth / 380)}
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
  );
}
