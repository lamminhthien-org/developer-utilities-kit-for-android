import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Crosshair,
  Loader2,
  MousePointerClick,
  MoveRight,
  RefreshCw,
  Zap,
} from "lucide-react";
import type { MacroAction, ScreenPreview } from "../lib/types";

export type CanvasToolMode = "tap" | "spam" | "swipe";

interface ScreenMacroCanvasProps {
  activeSerial: string | null;
  preview: ScreenPreview | null;
  isCapturing: boolean;
  onCapture: () => void;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  toolMode: CanvasToolMode;
  onChangeToolMode: (mode: CanvasToolMode) => void;
  fallbackWidth: number;
  fallbackHeight: number;
  actions: MacroAction[];
  hoveredIndex: number | null;
  playingStepIndex: number | null;
  selectedPoint: { x: number; y: number } | null;
  onSelectPoint: (pt: { x: number; y: number }) => void;
  onTapAt: (x: number, y: number) => void;
  onSwipeDraw: (x1: number, y1: number, x2: number, y2: number) => void;
}

interface Point {
  x: number;
  y: number;
}

export function ScreenMacroCanvas({
  activeSerial,
  preview,
  isCapturing,
  onCapture,
  autoRefresh,
  onToggleAutoRefresh,
  toolMode,
  onChangeToolMode,
  fallbackWidth,
  fallbackHeight,
  actions,
  hoveredIndex,
  playingStepIndex,
  selectedPoint,
  onSelectPoint,
  onTapAt,
  onSwipeDraw,
}: ScreenMacroCanvasProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [hoverPoint, setHoverPoint] = useState<Point | null>(null);
  const [dragStart, setDragStart] = useState<Point | null>(null);
  const [dragCurrent, setDragCurrent] = useState<Point | null>(null);

  const width = preview?.width ?? Math.max(1, fallbackWidth);
  const height = preview?.height ?? Math.max(1, fallbackHeight);

  const clientToDevice = useCallback(
    (clientX: number, clientY: number): Point | null => {
      const el = surfaceRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      return {
        x: Math.round(nx * width),
        y: Math.round(ny * height),
      };
    },
    [width, height],
  );

  // Clear drag state if mode changes
  useEffect(() => {
    setDragStart(null);
    setDragCurrent(null);
  }, [toolMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = clientToDevice(e.clientX, e.clientY);
    if (!pt) return;

    if (toolMode === "swipe") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragStart(pt);
      setDragCurrent(pt);
    } else if (toolMode === "spam") {
      onSelectPoint(pt);
    } else {
      onSelectPoint(pt);
      onTapAt(pt.x, pt.y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = clientToDevice(e.clientX, e.clientY);
    setHoverPoint(pt);
    if (toolMode === "swipe" && dragStart && pt) {
      setDragCurrent(pt);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (toolMode === "swipe" && dragStart) {
      const pt = clientToDevice(e.clientX, e.clientY) ?? dragCurrent ?? dragStart;
      const dist = Math.hypot(pt.x - dragStart.x, pt.y - dragStart.y);
      if (dist >= 15) {
        onSwipeDraw(dragStart.x, dragStart.y, pt.x, pt.y);
      }
      setDragStart(null);
      setDragCurrent(null);
    }
  };

  const handlePointerLeave = () => {
    setHoverPoint(null);
  };

  const toPct = (pt: Point) => ({
    x: (pt.x / width) * 100,
    y: (pt.y / height) * 100,
  });

  const isHighlighted = (idx: number) =>
    hoveredIndex === idx || playingStepIndex === idx;

  // Determine aspect ratio style for the phone frame
  const aspectRatio = `${width} / ${height}`;

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => onChangeToolMode("tap")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              toolMode === "tap"
                ? "bg-white text-emerald-700 shadow-sm dark:bg-zinc-900 dark:text-emerald-400"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
            title="Click on preview to add a Tap step"
          >
            <MousePointerClick className="h-3 w-3" />
            Tap
          </button>
          <button
            type="button"
            onClick={() => onChangeToolMode("spam")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              toolMode === "spam"
                ? "bg-white text-rose-600 shadow-sm dark:bg-zinc-900 dark:text-rose-400"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
            title="Pick a target point to generate rapid spam clicks"
          >
            <Zap className="h-3 w-3" />
            Spam
          </button>
          <button
            type="button"
            onClick={() => onChangeToolMode("swipe")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              toolMode === "swipe"
                ? "bg-white text-amber-600 shadow-sm dark:bg-zinc-900 dark:text-amber-400"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
            title="Click and drag on preview to draw a Swipe step"
          >
            <MoveRight className="h-3 w-3" />
            Swipe
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            disabled={!activeSerial}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition disabled:opacity-40 ${
              autoRefresh
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
            title="Auto-refresh preview every 2 seconds"
          >
            <RefreshCw
              className={`h-3 w-3 ${autoRefresh && isCapturing ? "animate-spin" : ""}`}
            />
            Auto
          </button>
          <button
            type="button"
            onClick={onCapture}
            disabled={!activeSerial || isCapturing}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {isCapturing ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Camera className="h-3 w-3" />
            )}
            Capture
          </button>
        </div>
      </div>

      {/* Canvas Container */}
      <div className="flex flex-col items-center justify-center bg-zinc-100/70 p-3 dark:bg-zinc-950/60">
        <div
          ref={surfaceRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          style={{ aspectRatio }}
          className="relative w-full max-w-[205px] select-none overflow-hidden rounded-xl border-2 border-zinc-300 bg-zinc-900 shadow-lg dark:border-zinc-700 cursor-crosshair touch-none"
        >
          {preview ? (
            <img
              src={preview.dataUrl}
              alt="Device screen preview"
              draggable={false}
              className="pointer-events-none h-full w-full object-fill"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-zinc-400">
              <Crosshair className="h-8 w-8 opacity-40" />
              <p className="text-xs font-medium text-zinc-300">
                No screen preview yet
              </p>
              <p className="text-[11px] leading-relaxed text-zinc-500">
                {activeSerial
                  ? "Click Capture to load a live screenshot, or tap/drag here using default coordinates."
                  : "Connect an emulator or device to capture a live screenshot."}
              </p>
              <span className="mt-1 rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                {width} × {height}
              </span>
            </div>
          )}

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
                      hi
                        ? "url(#macro-arrow-cyan)"
                        : "url(#macro-arrow-amber)"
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
          {toolMode === "spam" && selectedPoint && (() => {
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
        </div>

        {/* Helper caption */}
        <div className="mt-2.5 flex w-full items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>
            {toolMode === "tap" && "Click screenshot to add a Tap step."}
            {toolMode === "spam" &&
              "Click target point to aim your Spam Click burst."}
            {toolMode === "swipe" &&
              "Click & drag on screenshot to draw a Swipe."}
          </span>
          <span className="font-mono text-[10px] text-zinc-400">
            {width}×{height}
          </span>
        </div>
      </div>
    </div>
  );
}
