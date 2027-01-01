import React, { useCallback, useEffect, useRef, useState } from "react";
import { Crosshair } from "lucide-react";
import type { MacroAction, ScreenPreview } from "../lib/types";
import { CanvasOverlay } from "./screen-macro-canvas/CanvasOverlay";
import { CanvasToolbar } from "./screen-macro-canvas/CanvasToolbar";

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

  // Determine aspect ratio style for the phone frame
  const aspectRatio = `${width} / ${height}`;

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      <CanvasToolbar
        activeSerial={activeSerial}
        isCapturing={isCapturing}
        autoRefresh={autoRefresh}
        toolMode={toolMode}
        onChangeToolMode={onChangeToolMode}
        onToggleAutoRefresh={onToggleAutoRefresh}
        onCapture={onCapture}
      />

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

          <CanvasOverlay
            width={width}
            height={height}
            actions={actions}
            toolMode={toolMode}
            hoveredIndex={hoveredIndex}
            playingStepIndex={playingStepIndex}
            selectedPoint={selectedPoint}
            hoverPoint={hoverPoint}
            dragStart={dragStart}
            dragCurrent={dragCurrent}
          />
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
