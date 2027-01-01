import { useCallback, useEffect, useMemo, useState } from "react";
import type { CanvasToolMode } from "../ScreenMacroCanvas";
import { api } from "../../lib/tauri";
import type { MacroAction, ScreenPreview } from "../../lib/types";
import { useDevicesStore } from "../../store/devices";
import { useMacroStore } from "../../store/macro";
import { formatError, useUiStore } from "../../store/ui";
import {
  KEY_PRESETS,
  buildShellScript,
  estimateDurationMs,
} from "./macroUtils";
import { useMacroIo } from "./useMacroIo";

export function useMacroBuilder() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const script = useMacroStore((s) => s.script);
  const isRecording = useMacroStore((s) => s.isRecording);
  const isPlaying = useMacroStore((s) => s.isPlaying);
  const loops = useMacroStore((s) => s.loops);
  const speed = useMacroStore((s) => s.speed);
  const playbackEvent = useMacroStore((s) => s.playbackEvent);

  const setName = useMacroStore((s) => s.setName);
  const setLoops = useMacroStore((s) => s.setLoops);
  const setSpeed = useMacroStore((s) => s.setSpeed);
  const addAction = useMacroStore((s) => s.addAction);
  const addActions = useMacroStore((s) => s.addActions);
  const updateAction = useMacroStore((s) => s.updateAction);
  const duplicateAction = useMacroStore((s) => s.duplicateAction);
  const removeAction = useMacroStore((s) => s.removeAction);
  const clearActions = useMacroStore((s) => s.clearActions);
  const moveAction = useMacroStore((s) => s.moveAction);
  const setScreenSize = useMacroStore((s) => s.setScreenSize);

  const io = useMacroIo(activeSerial);

  const [preview, setPreview] = useState<ScreenPreview | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [toolMode, setToolMode] = useState<CanvasToolMode>("tap");
  const [selectedPoint, setSelectedPoint] = useState<{
    x: number;
    y: number;
  } | null>({ x: 540, y: 1200 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const [spamCount, setSpamCount] = useState("2");
  const [spamWindowMs, setSpamWindowMs] = useState("1000");

  const [newType, setNewType] = useState<MacroAction["type"]>("tap");
  const [x, setX] = useState("540");
  const [y, setY] = useState("1200");
  const [x2, setX2] = useState("540");
  const [y2, setY2] = useState("400");
  const [durationMs, setDurationMs] = useState("300");
  const [delayMs, setDelayMs] = useState("250");
  const [pauseMs, setPauseMs] = useState("500");
  const [textVal, setTextVal] = useState("");
  const [keycode, setKeycode] = useState("3");

  const [inspectorTab, setInspectorTab] = useState<"json" | "shell" | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  const capturePreview = useCallback(
    async (silent = false) => {
      if (!activeSerial) return;
      setIsCapturing(true);
      try {
        const res = await api.captureScreenPreview(activeSerial);
        setPreview(res);
        setScreenSize(res.width, res.height);
      } catch (err) {
        if (!silent) {
          addToast({
            kind: "error",
            title: "Screen capture failed",
            message: formatError(err),
          });
        }
        setAutoRefresh(false);
      } finally {
        setIsCapturing(false);
      }
    },
    [activeSerial, addToast, setScreenSize],
  );

  useEffect(() => {
    setPreview(null);
    setAutoRefresh(false);
  }, [activeSerial]);

  useEffect(() => {
    if (!autoRefresh || !activeSerial) return;
    const id = window.setInterval(() => {
      void capturePreview(true);
    }, 2000);
    return () => window.clearInterval(id);
  }, [autoRefresh, activeSerial, capturePreview]);

  const handleCanvasTap = (tx: number, ty: number) => {
    setX(String(tx));
    setY(String(ty));
    const d = Math.max(0, Number(delayMs) || 0);
    addAction({ type: "tap", x: tx, y: ty, delay_ms: d });
    addToast({
      kind: "info",
      title: `Added Tap (${tx}, ${ty})`,
      message: `Delay ${d}ms`,
    });
  };

  const handleCanvasSelectPoint = (pt: { x: number; y: number }) => {
    setSelectedPoint(pt);
    setX(String(pt.x));
    setY(String(pt.y));
  };

  const handleCanvasSwipe = (
    sx1: number,
    sy1: number,
    sx2: number,
    sy2: number,
  ) => {
    setX(String(sx1));
    setY(String(sy1));
    setX2(String(sx2));
    setY2(String(sy2));
    const d = Math.max(0, Number(delayMs) || 0);
    const dur = Math.max(50, Number(durationMs) || 300);
    addAction({
      type: "swipe",
      x1: sx1,
      y1: sy1,
      x2: sx2,
      y2: sy2,
      duration_ms: dur,
      delay_ms: d,
    });
    addToast({
      kind: "info",
      title: "Added Swipe",
      message: `(${sx1}, ${sy1}) → (${sx2}, ${sy2}) · ${dur}ms`,
    });
  };

  const handleAddSpamBurst = () => {
    const pt = selectedPoint ?? { x: Number(x) || 0, y: Number(y) || 0 };
    const count = Math.max(2, Math.min(50, Math.round(Number(spamCount) || 2)));
    const totalWindow = Math.max(0, Math.round(Number(spamWindowMs) || 0));
    const intervalMs = count > 1 ? Math.round(totalWindow / (count - 1)) : 0;

    const burst: MacroAction[] = [];
    for (let i = 0; i < count; i++) {
      burst.push({
        type: "tap",
        x: pt.x,
        y: pt.y,
        delay_ms: i === 0 ? 0 : intervalMs,
      });
    }
    addActions(burst);
    addToast({
      kind: "success",
      title: `Added ${count}× Spam Tap`,
      message: `Point (${pt.x}, ${pt.y}) · ${intervalMs}ms apart (${totalWindow}ms span)`,
    });
  };

  const handleAddAction = () => {
    const d = Math.max(0, Number(delayMs) || 0);
    const dur = Math.max(50, Number(durationMs) || 300);
    let action: MacroAction;
    switch (newType) {
      case "tap":
        action = {
          type: "tap",
          x: Number(x) || 0,
          y: Number(y) || 0,
          delay_ms: d,
        };
        break;
      case "swipe":
        action = {
          type: "swipe",
          x1: Number(x) || 0,
          y1: Number(y) || 0,
          x2: Number(x2) || 0,
          y2: Number(y2) || 0,
          duration_ms: dur,
          delay_ms: d,
        };
        break;
      case "sleep":
        action = {
          type: "sleep",
          duration_ms: Math.max(0, Number(pauseMs) || 500),
        };
        break;
      case "text":
        action = { type: "text", value: textVal, delay_ms: d };
        break;
      case "keyevent": {
        const code = Number(keycode) || 3;
        const preset = KEY_PRESETS.find((k) => k.code === code);
        action = {
          type: "keyevent",
          keycode: code,
          label: preset?.label ?? null,
          delay_ms: d,
        };
        break;
      }
    }
    addAction(action);
  };

  const handleCopyInspector = async () => {
    const content =
      inspectorTab === "shell"
        ? buildShellScript(script)
        : JSON.stringify(script, null, 2);
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      addToast({ kind: "error", title: "Failed to copy to clipboard" });
    }
  };

  const estDurationMs = useMemo(
    () => estimateDurationMs(script.actions, speed),
    [script.actions, speed],
  );

  const computedSpamInterval = useMemo(() => {
    const count = Math.max(2, Math.round(Number(spamCount) || 2));
    const win = Math.max(0, Math.round(Number(spamWindowMs) || 0));
    return Math.round(win / (count - 1));
  }, [spamCount, spamWindowMs]);

  const progressPct =
    playbackEvent && playbackEvent.totalSteps > 0
      ? Math.min(
          100,
          Math.round(
            (playbackEvent.currentStep / playbackEvent.totalSteps) * 100,
          ),
        )
      : 0;

  const playingStepIndex =
    isPlaying && playbackEvent && playbackEvent.currentStep > 0
      ? playbackEvent.currentStep - 1
      : null;

  return {
    activeSerial,
    script,
    isRecording,
    isPlaying,
    loops,
    speed,
    playbackEvent,
    setName,
    setLoops,
    setSpeed,
    updateAction,
    duplicateAction,
    removeAction,
    clearActions,
    moveAction,
    preview,
    isCapturing,
    autoRefresh,
    setAutoRefresh,
    toolMode,
    setToolMode,
    selectedPoint,
    hoveredIndex,
    setHoveredIndex,
    spamCount,
    setSpamCount,
    spamWindowMs,
    setSpamWindowMs,
    newType,
    setNewType,
    x,
    setX,
    y,
    setY,
    x2,
    setX2,
    y2,
    setY2,
    durationMs,
    setDurationMs,
    delayMs,
    setDelayMs,
    pauseMs,
    setPauseMs,
    textVal,
    setTextVal,
    keycode,
    setKeycode,
    inspectorTab,
    setInspectorTab,
    copied,
    capturePreview,
    ...io,
    handleCanvasTap,
    handleCanvasSelectPoint,
    handleCanvasSwipe,
    handleAddSpamBurst,
    handleAddAction,
    handleCopyInspector,
    estDurationMs,
    computedSpamInterval,
    progressPct,
    playingStepIndex,
  };
}
