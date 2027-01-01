import {
  Clock,
  Keyboard,
  MousePointerClick,
  MoveRight,
  Plus,
  Type,
} from "lucide-react";
import type { MacroAction } from "../../lib/types";
import { KEY_PRESETS, PAUSE_PRESETS } from "./macroUtils";

const STEP_TYPES = [
  { id: "tap", label: "Tap", icon: MousePointerClick },
  { id: "swipe", label: "Swipe", icon: MoveRight },
  { id: "sleep", label: "Pause (ms)", icon: Clock },
  { id: "text", label: "Text", icon: Type },
  { id: "keyevent", label: "Keyevent", icon: Keyboard },
] as const;

interface MacroStepBuilderProps {
  newType: MacroAction["type"];
  x: string;
  y: string;
  x2: string;
  y2: string;
  durationMs: string;
  delayMs: string;
  pauseMs: string;
  textVal: string;
  keycode: string;
  onNewTypeChange: (type: MacroAction["type"]) => void;
  onXChange: (value: string) => void;
  onYChange: (value: string) => void;
  onX2Change: (value: string) => void;
  onY2Change: (value: string) => void;
  onDurationMsChange: (value: string) => void;
  onDelayMsChange: (value: string) => void;
  onPauseMsChange: (value: string) => void;
  onTextValChange: (value: string) => void;
  onKeycodeChange: (value: string) => void;
  onAddAction: () => void;
}

export function MacroStepBuilder({
  newType,
  x,
  y,
  x2,
  y2,
  durationMs,
  delayMs,
  pauseMs,
  textVal,
  keycode,
  onNewTypeChange,
  onXChange,
  onYChange,
  onX2Change,
  onY2Change,
  onDurationMsChange,
  onDelayMsChange,
  onPauseMsChange,
  onTextValChange,
  onKeycodeChange,
  onAddAction,
}: MacroStepBuilderProps) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {STEP_TYPES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onNewTypeChange(id)}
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
                onChange={(e) => onXChange(e.target.value)}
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
                onChange={(e) => onYChange(e.target.value)}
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
                onChange={(e) => onX2Change(e.target.value)}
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
                onChange={(e) => onY2Change(e.target.value)}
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
                onChange={(e) => onDurationMsChange(e.target.value)}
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
                onChange={(e) => onPauseMsChange(e.target.value)}
                className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div className="flex flex-wrap gap-1 pb-0.5">
              {PAUSE_PRESETS.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onPauseMsChange(String(ms))}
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
              onChange={(e) => onTextValChange(e.target.value)}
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
                onChange={(e) => onKeycodeChange(e.target.value)}
                className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div className="flex flex-wrap gap-1 pb-0.5">
              {KEY_PRESETS.map((k) => (
                <button
                  key={k.code}
                  type="button"
                  onClick={() => onKeycodeChange(String(k.code))}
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
              onChange={(e) => onDelayMsChange(e.target.value)}
              className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        )}

        <button
          type="button"
          onClick={onAddAction}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Step
        </button>
      </div>
    </div>
  );
}
