import { useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  ArrowDown,
  ArrowUp,
  Circle,
  Code2,
  Download,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { MacroAction, MacroScript } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { useMacroStore } from "../store/macro";
import { formatError, useUiStore } from "../store/ui";

function describeAction(action: MacroAction): string {
  switch (action.type) {
    case "tap":
      return `Tap (${action.x}, ${action.y}) · delay ${action.delay_ms}ms`;
    case "swipe":
      return `Swipe (${action.x1},${action.y1}) → (${action.x2},${action.y2}) · ${action.duration_ms}ms`;
    case "sleep":
      return `Sleep ${action.duration_ms}ms`;
    case "text":
      return `Text "${action.value}" · delay ${action.delay_ms}ms`;
    case "keyevent":
      return `Key ${action.label ?? action.keycode} (${action.keycode}) · delay ${action.delay_ms}ms`;
  }
}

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
  const removeAction = useMacroStore((s) => s.removeAction);
  const moveAction = useMacroStore((s) => s.moveAction);

  const [newType, setNewType] = useState<MacroAction["type"]>("tap");
  const [x, setX] = useState("540");
  const [y, setY] = useState("1200");
  const [x2, setX2] = useState("540");
  const [y2, setY2] = useState("400");
  const [durationMs, setDurationMs] = useState("300");
  const [delayMs, setDelayMs] = useState("250");
  const [textVal, setTextVal] = useState("");
  const [keycode, setKeycode] = useState("3");
  const [jsonDrawerOpen, setJsonDrawerOpen] = useState(false);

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
        action = { type: "sleep", duration_ms: dur };
        break;
      case "text":
        action = { type: "text", value: textVal, delay_ms: d };
        break;
      case "keyevent":
        action = {
          type: "keyevent",
          keycode: Number(keycode) || 3,
          label: null,
          delay_ms: d,
        };
        break;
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

  const progressPct =
    playbackEvent && playbackEvent.totalSteps > 0
      ? Math.min(
          100,
          Math.round(
            (playbackEvent.currentStep / playbackEvent.totalSteps) * 100,
          ),
        )
      : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Macro Engine
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Record, edit, import/export, and replay touch automation scripts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleImportJson()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={() => setJsonDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Code2 className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => void handleToggleRecord()}
            disabled={!activeSerial}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white shadow-sm disabled:opacity-50 ${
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
            {isRecording ? "Stop Recording" : "Record"}
          </button>
        </div>
      </div>

      {/* Script Name & Playback Bar */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={script.name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Macro name"
            className="min-w-[180px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />

          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-500">Loops</span>
            <input
              type="number"
              min={1}
              max={999}
              value={loops}
              onChange={(e) => setLoops(Number(e.target.value) || 1)}
              className="w-16 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-500">Speed</span>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-24 accent-emerald-500"
            />
            <span className="w-9 font-mono text-zinc-800 dark:text-zinc-200">
              {speed.toFixed(1)}x
            </span>
          </div>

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

      {/* Add Manual Action */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Action
            </label>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as MacroAction["type"])}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="tap">Tap</option>
              <option value="swipe">Swipe</option>
              <option value="sleep">Sleep</option>
              <option value="text">Text</option>
              <option value="keyevent">Keyevent</option>
            </select>
          </div>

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
            </>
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
          )}

          {(newType === "swipe" || newType === "sleep") && (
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
          )}

          {newType !== "sleep" && (
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Delay ms
              </label>
              <input
                type="number"
                value={delayMs}
                onChange={(e) => setDelayMs(e.target.value)}
                className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleAddAction}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </div>

      {/* Action List */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
        {script.actions.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No actions yet. Press <strong>Record</strong> or add manual steps
            above.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {script.actions.map((action, index) => (
              <div
                key={`${action.type}-${index}`}
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-100 font-mono text-[10px] font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    {index + 1}
                  </span>
                  <span className="shrink-0 rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                    {action.type}
                  </span>
                  <span className="truncate font-mono text-xs text-zinc-800 dark:text-zinc-200">
                    {describeAction(action)}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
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
                    onClick={() => removeAction(index)}
                    className="rounded p-1 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                    title="Delete action"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* JSON Preview Drawer/Modal */}
      {jsonDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Macro JSON Preview
              </h3>
              <button
                type="button"
                onClick={() => setJsonDrawerOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-400">
              {JSON.stringify(script, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
