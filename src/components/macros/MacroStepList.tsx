import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import type { MacroAction } from "../../lib/types";
import { actionToAdbCommand } from "./macroUtils";

interface MacroStepListProps {
  actions: MacroAction[];
  playingStepIndex: number | null;
  onHoverIndex: (index: number | null) => void;
  onUpdateAction: (index: number, action: MacroAction) => void;
  onMoveAction: (index: number, delta: -1 | 1) => void;
  onDuplicateAction: (index: number) => void;
  onRemoveAction: (index: number) => void;
  onClearActions: () => void;
}

function getBadgeStyle(type: MacroAction["type"]): string {
  switch (type) {
    case "tap":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case "swipe":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-400";
    case "sleep":
      return "bg-sky-500/10 text-sky-700 dark:text-sky-400";
    default:
      return "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300";
  }
}

export function MacroStepList({
  actions,
  playingStepIndex,
  onHoverIndex,
  onUpdateAction,
  onMoveAction,
  onDuplicateAction,
  onRemoveAction,
  onClearActions,
}: MacroStepListProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
          <span>Steps</span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
            {actions.length}
          </span>
        </div>
        {actions.length > 0 && (
          <button
            type="button"
            onClick={onClearActions}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-red-500/10 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
          >
            <Trash2 className="h-3 w-3" />
            Clear all
          </button>
        )}
      </div>

      {actions.length === 0 ? (
        <div className="px-6 py-14 text-center text-xs text-zinc-500 dark:text-zinc-400">
          No steps yet. Capture a screenshot on the left to click{" "}
          <strong>Tap</strong>, aim a <strong>Spam</strong> burst, drag a{" "}
          <strong>Swipe</strong>, or add manual steps above.
        </div>
      ) : (
        <div className="max-h-[560px] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/80">
          {actions.map((action, index) => {
            const isActiveStep = playingStepIndex === index;
            const badgeStyle = getBadgeStyle(action.type);

            return (
              <div
                key={`${action.type}-${index}`}
                onMouseEnter={() => onHoverIndex(index)}
                onMouseLeave={() => onHoverIndex(null)}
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
                              ...action,
                              delay_ms: Math.max(
                                0,
                                Number(e.target.value) || 0,
                              ),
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
                              ...action,
                              delay_ms: Math.max(
                                0,
                                Number(e.target.value) || 0,
                              ),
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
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
                            onUpdateAction(index, {
                              ...action,
                              delay_ms: Math.max(
                                0,
                                Number(e.target.value) || 0,
                              ),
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
                            onUpdateAction(index, {
                              ...action,
                              keycode: Number(e.target.value) || 3,
                            })
                          }
                          className="w-14 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                        {action.label && (
                          <span className="text-zinc-400">
                            ({action.label})
                          </span>
                        )}
                        <span className="ml-1">wait</span>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={action.delay_ms}
                          onChange={(e) =>
                            onUpdateAction(index, {
                              ...action,
                              delay_ms: Math.max(
                                0,
                                Number(e.target.value) || 0,
                              ),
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
                      onClick={() => onMoveAction(index, -1)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === actions.length - 1}
                      onClick={() => onMoveAction(index, 1)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateAction(index)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      title="Duplicate step"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveAction(index)}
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
  );
}
