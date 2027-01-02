import {
  Copy,
  Crosshair,
  GitBranch,
  MousePointerClick,
  RefreshCw,
  Smartphone,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useUiStore } from "../../store/ui";
import { shortClassName } from "../ui-inspector/treeUtils";
import type { JourneyEdge, JourneyNode } from "./types";

interface JourneyInspectorDrawerProps {
  activeSerial: string | null;
  selectedNode: JourneyNode | null;
  selectedEdge: JourneyEdge | null;
  nodes: JourneyNode[];
  isBusy: boolean;
  onClose: () => void;
  onUpdateNode: (nodeId: string, patch: { title?: string; note?: string }) => void;
  onUpdateEdge: (edgeId: string, patch: { label?: string; note?: string }) => void;
  onSetCurrentScreen: (nodeId: string) => void;
  onRecaptureNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onRetapCoords: (x: number, y: number, label: string) => void;
  onSelectEdge: (edgeId: string) => void;
}

export function JourneyInspectorDrawer({
  activeSerial,
  selectedNode,
  selectedEdge,
  nodes,
  isBusy,
  onClose,
  onUpdateNode,
  onUpdateEdge,
  onSetCurrentScreen,
  onRecaptureNode,
  onDeleteNode,
  onDeleteEdge,
  onRetapCoords,
  onSelectEdge,
}: JourneyInspectorDrawerProps) {
  if (!selectedNode && !selectedEdge) return null;

  const addToast = useUiStore.getState().addToast;
  const handleCopyText = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      addToast({ kind: "success", title: `Copied ${label}` });
    } catch {
      addToast({ kind: "error", title: `Failed to copy ${label}` });
    }
  };

  const findTitle = (id: string) =>
    nodes.find((n) => n.id === id)?.data.title ?? id;

  return (
    <div className="flex h-full w-[290px] shrink-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/80">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {selectedNode ? (
            <>
              <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
              Screen Node
            </>
          ) : (
            <>
              <GitBranch className="h-3.5 w-3.5 text-sky-500" />
              Step #{selectedEdge?.data?.stepNumber} Transition
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {selectedNode && (
          <>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Screen Name
              </label>
              <input
                type="text"
                value={selectedNode.data.title}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { title: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <StickyNote className="h-3 w-3 text-amber-500" />
                Screen Note
              </label>
              <textarea
                rows={3}
                value={selectedNode.data.note}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { note: e.target.value })
                }
                placeholder="Add notes about this screen state, expected UI, or edge cases…"
                className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              />
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex justify-between py-0.5">
                <span className="text-zinc-500">Resolution</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">
                  {selectedNode.data.snapshot.screenWidth}×
                  {selectedNode.data.snapshot.screenHeight}
                </span>
              </div>
              {selectedNode.data.activity && (
                <div className="mt-1 border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                  <div className="text-[10px] text-zinc-500">Activity</div>
                  <div className="break-all font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
                    {selectedNode.data.activity}
                  </div>
                </div>
              )}
            </div>

            {selectedNode.data.hotspots.length > 0 && (
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Recorded Taps ({selectedNode.data.hotspots.length})
                </div>
                <div className="space-y-1">
                  {selectedNode.data.hotspots.map((spot) => (
                    <button
                      key={spot.edgeId}
                      type="button"
                      onClick={() => onSelectEdge(spot.edgeId)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-left transition-colors hover:border-emerald-500/50 hover:bg-emerald-50/40 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-emerald-950/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-bold text-white">
                            {spot.stepNumber}
                          </span>
                          <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                            {spot.label}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                          ({spot.x}, {spot.y}) → {findTitle(spot.targetScreenId)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              {!selectedNode.data.isCurrent && (
                <button
                  type="button"
                  onClick={() => onSetCurrentScreen(selectedNode.id)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Set as Active Branch Point
                </button>
              )}
              <button
                type="button"
                disabled={isBusy || !activeSerial}
                onClick={() => onRecaptureNode(selectedNode.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-capture This Screen
              </button>
              <button
                type="button"
                onClick={() => onDeleteNode(selectedNode.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Screen Node
              </button>
            </div>
          </>
        )}

        {selectedEdge && selectedEdge.data && (
          <>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="font-medium text-zinc-800 dark:text-zinc-200">
                {findTitle(selectedEdge.source)} → {findTitle(selectedEdge.target)}
              </div>
              <div className="mt-0.5 text-[10px] uppercase tracking-wider text-zinc-500">
                Action: {selectedEdge.data.actionType}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Arrow Label
              </label>
              <input
                type="text"
                value={selectedEdge.data.label}
                onChange={(e) =>
                  onUpdateEdge(selectedEdge.id, { label: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <StickyNote className="h-3 w-3 text-amber-500" />
                Step Note (shown on diagram)
              </label>
              <textarea
                rows={4}
                value={selectedEdge.data.note}
                onChange={(e) =>
                  onUpdateEdge(selectedEdge.id, { note: e.target.value })
                }
                placeholder="Write a note for this button interaction…"
                className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              />
            </div>

            {selectedEdge.data.x !== undefined &&
              selectedEdge.data.y !== undefined && (
                <div className="space-y-1 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Coordinates</span>
                    <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                      ({selectedEdge.data.x}, {selectedEdge.data.y})
                    </span>
                  </div>
                  {selectedEdge.data.normX !== undefined &&
                    selectedEdge.data.normY !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Normalized</span>
                        <span className="font-mono text-zinc-700 dark:text-zinc-300">
                          ({selectedEdge.data.normX}, {selectedEdge.data.normY})
                        </span>
                      </div>
                    )}
                  {selectedEdge.data.elementMeta?.className && (
                    <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                      <div className="text-[10px] text-zinc-500">Class / View</div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        {shortClassName(selectedEdge.data.elementMeta.className)}
                      </div>
                      <div className="break-all font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                        {selectedEdge.data.elementMeta.className}
                      </div>
                    </div>
                  )}
                  {selectedEdge.data.elementMeta?.xpath && (
                    <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-zinc-500">XPath</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              "XPath",
                              selectedEdge.data!.elementMeta!.xpath,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                        >
                          <Copy className="h-2.5 w-2.5" />
                          Copy
                        </button>
                      </div>
                      <div className="break-all font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                        {selectedEdge.data.elementMeta.xpath}
                      </div>
                    </div>
                  )}
                  {selectedEdge.data.elementMeta?.contentDesc && (
                    <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                      <div className="text-[10px] text-zinc-500">Content Desc</div>
                      <div className="text-zinc-800 dark:text-zinc-200">
                        {selectedEdge.data.elementMeta.contentDesc}
                      </div>
                    </div>
                  )}
                  {selectedEdge.data.elementMeta?.boundsRaw && (
                    <div className="flex justify-between border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                      <span className="text-zinc-500">Bounds</span>
                      <span className="font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
                        {selectedEdge.data.elementMeta.boundsRaw}
                      </span>
                    </div>
                  )}
                  {selectedEdge.data.elementMeta?.resourceId && (
                    <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                      <div className="text-[10px] text-zinc-500">Resource ID</div>
                      <div className="break-all font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
                        {selectedEdge.data.elementMeta.resourceId}
                      </div>
                    </div>
                  )}
                  {selectedEdge.data.elementMeta?.text && (
                    <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
                      <div className="text-[10px] text-zinc-500">Element Text</div>
                      <div className="text-zinc-800 dark:text-zinc-200">
                        {selectedEdge.data.elementMeta.text}
                      </div>
                    </div>
                  )}
                </div>
              )}

            <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              {selectedEdge.data.x !== undefined &&
                selectedEdge.data.y !== undefined && (
                  <button
                    type="button"
                    disabled={isBusy || !activeSerial}
                    onClick={() =>
                      onRetapCoords(
                        selectedEdge.data!.x!,
                        selectedEdge.data!.y!,
                        selectedEdge.data!.label,
                      )
                    }
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-45 dark:text-emerald-400"
                  >
                    <MousePointerClick className="h-3.5 w-3.5" />
                    Re-tap ({selectedEdge.data.x}, {selectedEdge.data.y})
                  </button>
                )}
              <button
                type="button"
                onClick={() => onDeleteEdge(selectedEdge.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Transition
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
