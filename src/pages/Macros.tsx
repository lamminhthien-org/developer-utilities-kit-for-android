import { useCallback, useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Circle,
  Clock,
  Code2,
  Copy,
  Download,
  Keyboard,
  MousePointerClick,
  MoveRight,
  Play,
  Plus,
  Square,
  Terminal,
  Trash2,
  Type,
  Upload,
  X,
  Zap,
} from "lucide-react";
import {
  ScreenMacroCanvas,
  type CanvasToolMode,
} from "../components/ScreenMacroCanvas";
import { api } from "../lib/tauri";
import type { MacroAction, MacroScript, ScreenPreview } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { useMacroStore } from "../store/macro";
import { formatError, useUiStore } from "../store/ui";

function escapeShellText(input: string): string {
  return input.replace(/ /g, "%s").replace(/([\\'"`$&;|()<>!#*?[\]~{}])/g, "\\$1");
}

function actionToAdbCommand(action: MacroAction): string {
  switch (action.type) {
    case "tap":
      return `adb shell input tap ${action.x} ${action.y}`;
    case "swipe":
      return `adb shell input swipe ${action.x1} ${action.y1} ${action.x2} ${action.y2} ${action.duration_ms}`;
    case "sleep":
      return `sleep ${(action.duration_ms / 1000).toFixed(3).replace(/\.?0+$/, "") || "0"}  # ${action.duration_ms}ms`;
    case "text":
      return `adb shell input text ${escapeShellText(action.value)}`;
    case "keyevent":
      return `adb shell input keyevent ${action.keycode}${action.label ? `  # ${action.label}` : ""}`;
  }
}

function buildShellScript(script: MacroScript): string {
  const lines = [
    `# Macro: ${script.name}`,
    `# Resolution: ${script.screenWidth ?? 1080}x${script.screenHeight ?? 2400}`,
    `# Steps: ${script.actions.length}`,
    "",
  ];
  for (const action of script.actions) {
    if (action.type !== "sleep" && action.delay_ms > 0) {
      lines.push(
        `sleep ${(action.delay_ms / 1000).toFixed(3).replace(/\.?0+$/, "") || "0"}  # wait ${action.delay_ms}ms`,
      );
    }
    lines.push(actionToAdbCommand(action));
  }
  return lines.join("\n");
}

function estimateDurationMs(actions: MacroAction[], speed: number): number {
  const raw = actions.reduce((sum, a) => {
    if (a.type === "sleep") return sum + a.duration_ms;
    if (a.type === "swipe") return sum + a.delay_ms + a.duration_ms;
    return sum + a.delay_ms;
  }, 0);
  return Math.round(raw / Math.max(0.25, speed));
}

const PAUSE_PRESETS = [100, 250, 500, 1000, 2000];

const KEY_PRESETS = [
  { label: "Back", code: 4 },
  { label: "Home", code: 3 },
  { label: "Recents", code: 187 },
  { label: "Enter", code: 66 },
];

const SPAM_PRESETS = [
  { label: "2x / 1s", count: 2, windowMs: 1000, desc: "Double click" },
  { label: "2x / 300ms", count: 2, windowMs: 300, desc: "Fast double" },
  { label: "3x / 600ms", count: 3, windowMs: 600, desc: "Triple tap" },
  { label: "5x / 500ms", count: 5, windowMs: 500, desc: "Order burst" },
];

export function MacrosPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const script = useMacroStore((s) => s.script);
  const isRecording = useMacroStore((s) => s.isRecording);
  const isPlaying = useMacroStore((s) => s.isPlaying);
  const loops = useMacroStore((s) => s.loops);
  const speed = useMacroStore((s) => s.speed);
  const playbackEvent = useMacroStore((s) => s.playbackEvent);

  const setScript = useMacroStore((s) => s.setScript);
  const setName = useMacroStore((s) => s.setName);
  const setIsRecording = useMacroStore((s) => s.setIsRecording);
  const setIsPlaying = useMacroStore((s) => s.setIsPlaying);
  const setLoops = useMacroStore((s) => s.setLoops);
  const setSpeed = useMacroStore((s) => s.setSpeed);
  const setPlaybackEvent = useMacroStore((s) => s.setPlaybackEvent);
  const addAction = useMacroStore((s) => s.addAction);
  const addActions = useMacroStore((s) => s.addActions);
  const updateAction = useMacroStore((s) => s.updateAction);
  const duplicateAction = useMacroStore((s) => s.duplicateAction);
  const removeAction = useMacroStore((s) => s.removeAction);
  const clearActions = useMacroStore((s) => s.clearActions);
  const moveAction = useMacroStore((s) => s.moveAction);
  const setScreenSize = useMacroStore((s) => s.setScreenSize);

  // Screenshot preview state
  const [preview, setPreview] = useState<ScreenPreview | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [toolMode, setToolMode] = useState<CanvasToolMode>("tap");
  const [selectedPoint, setSelectedPoint] = useState<{ x: number; y: number } | null>({
    x: 540,
    y: 1200,
  });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Spam Click / Burst Tap config
  const [spamCount, setSpamCount] = useState("2");
  const [spamWindowMs, setSpamWindowMs] = useState("1000");

  // Manual step builder state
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

  // Inspector Modal
  const [inspectorTab, setInspectorTab] = useState<"json" | "shell" | null>(null);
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

  // Reset preview when switching device
  useEffect(() => {
    setPreview(null);
    setAutoRefresh(false);
  }, [activeSerial]);

  // Auto-refresh timer
  useEffect(() => {
    if (!autoRefresh || !activeSerial) return;
    const id = window.setInterval(() => {
      void capturePreview(true);
    }, 2000);
    return () => window.clearInterval(id);
  }, [autoRefresh, activeSerial, capturePreview]);

  // Playback events
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    api
      .onMacroPlaybackEvent((evt) => {
        if (cancelled) return;
        setPlaybackEvent(evt);
        if (
          evt.status === "completed" ||
          evt.status === "stopped" ||
          evt.status === "error"
        ) {
          setIsPlaying(false);
          if (evt.status === "completed") {
            addToast({ kind: "success", title: "Macro completed" });
          } else if (evt.status === "error") {
            addToast({
              kind: "error",
              title: "Macro playback error",
              message: evt.message,
            });
          }
        }
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [setPlaybackEvent, setIsPlaying, addToast]);

  const handleToggleRecord = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "Select an active device first" });
      return;
    }
    try {
      if (!isRecording) {
        await api.startMacroRecording(activeSerial);
        setIsRecording(true);
        addToast({
          kind: "info",
          title: "Recording started",
          message: "Tap or swipe on your device, then press Stop.",
        });
      } else {
        const recorded = await api.stopMacroRecording(script.name);
        setIsRecording(false);
        setScript(recorded);
        addToast({
          kind: "success",
          title: "Recording saved",
          message: `${recorded.actions.length} actions captured.`,
        });
      }
    } catch (err) {
      setIsRecording(false);
      addToast({
        kind: "error",
        title: "Macro recording error",
        message: formatError(err),
      });
    }
  };

  const handlePlay = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "Select an active device first" });
      return;
    }
    if (script.actions.length === 0) {
      addToast({ kind: "warning", title: "Macro has no actions" });
      return;
    }
    try {
      setIsPlaying(true);
      await api.playMacro({
        serial: activeSerial,
        script,
        loops,
        speed,
      });
    } catch (err) {
      setIsPlaying(false);
      addToast({
        kind: "error",
        title: "Failed to start macro",
        message: formatError(err),
      });
    }
  };

  const handleStop = async () => {
    try {
      await api.stopMacroPlayback();
      setIsPlaying(false);
      addToast({ kind: "info", title: "Playback stopped" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Stop failed",
        message: formatError(err),
      });
    }
  };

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

  const handleCanvasSwipe = (sx1: number, sy1: number, sx2: number, sy2: number) => {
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
      title: `Added Swipe`,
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
        action = { type: "sleep", duration_ms: Math.max(0, Number(pauseMs) || 500) };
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

  const handleImportJson = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (typeof selected !== "string") return;
      const loaded: MacroScript = await api.loadMacroJson(selected);
      setScript(loaded);
      addToast({
        kind: "success",
        title: "Macro imported",
        message: `${loaded.name} (${loaded.actions.length} actions)`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Import failed",
        message: formatError(err),
      });
    }
  };

  const handleExportJson = async () => {
    try {
      const selected = await save({
        defaultPath: `${script.name.toLowerCase().replace(/\s+/g, "-") || "macro"}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (typeof selected !== "string") return;
      await api.saveMacroJson(selected, script);
      addToast({
        kind: "success",
        title: "Macro exported",
        message: selected,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Export failed",
        message: formatError(err),
      });
    }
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

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Visual Macro Builder
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Capture device screen, click/draw taps, spam bursts &amp; swipes,
            and pause between steps — no recording required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleImportJson()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab("shell")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Terminal className="h-3.5 w-3.5" />
            Commands
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab("json")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Code2 className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => void handleToggleRecord()}
            disabled={!activeSerial}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white shadow-sm disabled:opacity-50 ${
              isRecording
                ? "animate-pulse bg-red-600 hover:bg-red-700"
                : "bg-red-500 hover:bg-red-600"
            }`}
          >
            {isRecording ? (
              <Square className="h-3.5 w-3.5" />
            ) : (
              <Circle className="h-3.5 w-3.5 fill-current" />
            )}
            {isRecording ? "Stop Rec" : "Record"}
          </button>
        </div>
      </div>

      {/* Script Name & Playback Bar */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={script.name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Macro name"
            className="min-w-[160px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-zinc-500">Loops</span>
            <input
              type="number"
              min={1}
              max={999}
              value={loops}
              onChange={(e) => setLoops(Number(e.target.value) || 1)}
              className="w-14 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-zinc-500">Speed</span>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-20 accent-emerald-500"
            />
            <span className="w-8 font-mono text-zinc-800 dark:text-zinc-200">
              {speed.toFixed(1)}x
            </span>
          </div>

          <span className="hidden rounded-md bg-zinc-100 px-2 py-1 font-mono text-[10px] text-zinc-500 sm:inline-block dark:bg-zinc-800 dark:text-zinc-400">
            ~{(estDurationMs / 1000).toFixed(2)}s / loop
          </span>

          {isPlaying ? (
            <button
              type="button"
              onClick={() => void handleStop()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-600"
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handlePlay()}
              disabled={!activeSerial || script.actions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Play
            </button>
          )}
        </div>

        {/* Live Progress */}
        {playbackEvent && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>
                {playbackEvent.message} (Loop {playbackEvent.currentLoop}/
                {playbackEvent.totalLoops})
              </span>
              <span className="font-mono">
                {playbackEvent.currentStep}/{playbackEvent.totalSteps} ({progressPct}
                %)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Column Visual Builder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
        {/* Left: Interactive Screen Preview & Spam Burst Tool */}
        <div className="space-y-4">
          <ScreenMacroCanvas
            activeSerial={activeSerial}
            preview={preview}
            isCapturing={isCapturing}
            onCapture={() => void capturePreview(false)}
            autoRefresh={autoRefresh}
            onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
            toolMode={toolMode}
            onChangeToolMode={setToolMode}
            fallbackWidth={script.screenWidth ?? 1080}
            fallbackHeight={script.screenHeight ?? 2400}
            actions={script.actions}
            hoveredIndex={hoveredIndex}
            playingStepIndex={playingStepIndex}
            selectedPoint={selectedPoint}
            onSelectPoint={handleCanvasSelectPoint}
            onTapAt={handleCanvasTap}
            onSwipeDraw={handleCanvasSwipe}
          />

          {/* Spam Click / Burst Tap Generator */}
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <Zap className="h-3.5 w-3.5" />
                Spam Click / Debounce Test
              </div>
              <span className="font-mono text-[10px] text-rose-600/80 dark:text-rose-400/80">
                ({selectedPoint?.x ?? x}, {selectedPoint?.y ?? y})
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400">
              Generate rapid taps at the selected point to test double-click,
              debounce, or duplicate order guards.
            </p>

            {/* Quick Presets */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SPAM_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setSpamCount(String(p.count));
                    setSpamWindowMs(String(p.windowMs));
                  }}
                  className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-zinc-900 dark:text-rose-300 dark:hover:bg-rose-900/40"
                  title={p.desc}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex items-end gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Clicks
                </label>
                <input
                  type="number"
                  min={2}
                  max={50}
                  value={spamCount}
                  onChange={(e) => setSpamCount(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  In Window (ms)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30000}
                  step={50}
                  value={spamWindowMs}
                  onChange={(e) => setSpamWindowMs(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <button
                type="button"
                onClick={handleAddSpamBurst}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-rose-700"
              >
                <Zap className="h-3.5 w-3.5" />
                Add Burst
              </button>
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
              Interval: ~{computedSpamInterval}ms between each tap
            </div>
          </div>
        </div>

        {/* Right: Step Builder & Action Timeline */}
        <div className="flex min-w-0 flex-col gap-4">
          {/* No-Code Add Step Panel */}
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "tap", label: "Tap", icon: MousePointerClick },
                  { id: "swipe", label: "Swipe", icon: MoveRight },
                  { id: "sleep", label: "Pause (ms)", icon: Clock },
                  { id: "text", label: "Text", icon: Type },
                  { id: "keyevent", label: "Keyevent", icon: Keyboard },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setNewType(id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    newType === id
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-2">
              {(newType === "tap" || newType === "swipe") && (
                <>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      X
                    </label>
                    <input
                      type="number"
                      value={x}
                      onChange={(e) => setX(e.target.value)}
                      className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Y
                    </label>
                    <input
                      type="number"
                      value={y}
                      onChange={(e) => setY(e.target.value)}
                      className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                </>
              )}

              {newType === "swipe" && (
                <>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      X2
                    </label>
                    <input
                      type="number"
                      value={x2}
                      onChange={(e) => setX2(e.target.value)}
                      className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Y2
                    </label>
                    <input
                      type="number"
                      value={y2}
                      onChange={(e) => setY2(e.target.value)}
                      className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Duration ms
                    </label>
                    <input
                      type="number"
                      value={durationMs}
                      onChange={(e) => setDurationMs(e.target.value)}
                      className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                </>
              )}

              {newType === "sleep" && (
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Pause ms
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={pauseMs}
                      onChange={(e) => setPauseMs(e.target.value)}
                      className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 pb-0.5">
                    {PAUSE_PRESETS.map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => setPauseMs(String(ms))}
                        className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                      >
                        {ms}ms
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {newType === "text" && (
                <div className="min-w-[160px] flex-1">
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Text
                  </label>
                  <input
                    type="text"
                    value={textVal}
                    onChange={(e) => setTextVal(e.target.value)}
                    placeholder="Hello world"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              )}

              {newType === "keyevent" && (
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Keycode
                    </label>
                    <input
                      type="number"
                      value={keycode}
                      onChange={(e) => setKeycode(e.target.value)}
                      className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 pb-0.5">
                    {KEY_PRESETS.map((k) => (
                      <button
                        key={k.code}
                        type="button"
                        onClick={() => setKeycode(String(k.code))}
                        className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {newType !== "sleep" && (
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Delay ms
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={delayMs}
                    onChange={(e) => setDelayMs(e.target.value)}
                    className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleAddAction}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Step
              </button>
            </div>
          </div>

          {/* Step List Header */}
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                <span>Steps</span>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                  {script.actions.length}
                </span>
              </div>
              {script.actions.length > 0 && (
                <button
                  type="button"
                  onClick={clearActions}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-red-500/10 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear all
                </button>
              )}
            </div>

            {script.actions.length === 0 ? (
              <div className="px-6 py-14 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No steps yet. Capture a screenshot on the left to click{" "}
                <strong>Tap</strong>, aim a <strong>Spam</strong> burst, drag a{" "}
                <strong>Swipe</strong>, or add manual steps above.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 max-h-[560px] overflow-y-auto">
                {script.actions.map((action, index) => {
                  const isActiveStep = playingStepIndex === index;
                  const badgeStyle =
                    action.type === "tap"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : action.type === "swipe"
                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        : action.type === "sleep"
                          ? "bg-sky-500/10 text-sky-700 dark:text-sky-400"
                          : "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300";

                  return (
                    <div
                      key={`${action.type}-${index}`}
                      onMouseEnter={() => setHoveredIndex(index)}
                      onMouseLeave={() => setHoveredIndex(null)}
                      className={`px-3.5 py-2.5 transition ${
                        isActiveStep
                          ? "bg-cyan-500/10 ring-1 ring-inset ring-cyan-500/30"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-zinc-100 font-mono text-[10px] font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                            {index + 1}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${badgeStyle}`}
                          >
                            {action.type === "sleep" ? "pause" : action.type}
                          </span>

                          {/* Inline editable fields */}
                          {action.type === "tap" && (
                            <div className="flex flex-wrap items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              <span>X</span>
                              <input
                                type="number"
                                value={action.x}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    x: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-16 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>Y</span>
                              <input
                                type="number"
                                value={action.y}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    y: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-16 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span className="ml-1">wait</span>
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={action.delay_ms}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    delay_ms: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>ms</span>
                            </div>
                          )}

                          {action.type === "swipe" && (
                            <div className="flex flex-wrap items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              <input
                                type="number"
                                value={action.x1}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    x1: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                                title="Start X"
                              />
                              <span>,</span>
                              <input
                                type="number"
                                value={action.y1}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    y1: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                                title="Start Y"
                              />
                              <span>→</span>
                              <input
                                type="number"
                                value={action.x2}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    x2: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                                title="End X"
                              />
                              <span>,</span>
                              <input
                                type="number"
                                value={action.y2}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    y2: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                                title="End Y"
                              />
                              <span className="ml-1">dur</span>
                              <input
                                type="number"
                                min={50}
                                step={50}
                                value={action.duration_ms}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    duration_ms: Math.max(
                                      50,
                                      Number(e.target.value) || 50,
                                    ),
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>wait</span>
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={action.delay_ms}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    delay_ms: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>ms</span>
                            </div>
                          )}

                          {action.type === "sleep" && (
                            <div className="flex items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              <span>for</span>
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={action.duration_ms}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    duration_ms: Math.max(
                                      0,
                                      Number(e.target.value) || 0,
                                    ),
                                  })
                                }
                                className="w-20 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>ms</span>
                            </div>
                          )}

                          {action.type === "text" && (
                            <div className="flex flex-wrap items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              <input
                                type="text"
                                value={action.value}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    value: e.target.value,
                                  })
                                }
                                className="w-36 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>wait</span>
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={action.delay_ms}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    delay_ms: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>ms</span>
                            </div>
                          )}

                          {action.type === "keyevent" && (
                            <div className="flex flex-wrap items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              <span>code</span>
                              <input
                                type="number"
                                value={action.keycode}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    keycode: Number(e.target.value) || 3,
                                  })
                                }
                                className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              {action.label && (
                                <span className="text-zinc-400">({action.label})</span>
                              )}
                              <span className="ml-1">wait</span>
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={action.delay_ms}
                                onChange={(e) =>
                                  updateAction(index, {
                                    ...action,
                                    delay_ms: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                              />
                              <span>ms</span>
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveAction(index, -1)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === script.actions.length - 1}
                            onClick={() => moveAction(index, 1)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateAction(index)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            title="Duplicate step"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeAction(index)}
                            className="rounded p-1 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                            title="Delete step"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* ADB Command preview line */}
                      <div className="mt-1 pl-7 font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                        $ {actionToAdbCommand(action)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inspector Modal (Commands / JSON) */}
      {inspectorTab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInspectorTab("shell")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                    inspectorTab === "shell"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  ADB Commands
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("json")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                    inspectorTab === "json"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  JSON
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyInspector()}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab(null)}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-400">
              {inspectorTab === "shell"
                ? buildShellScript(script)
                : JSON.stringify(script, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
