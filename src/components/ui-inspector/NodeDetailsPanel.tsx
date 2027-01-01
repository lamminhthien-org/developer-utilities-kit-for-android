import { Code2, Copy, Crosshair, Loader2 } from "lucide-react";
import type { UiNode } from "../../lib/types";
import { nodeArea, shortClassName } from "./treeUtils";

interface NodeDetailsPanelProps {
  activeSerial: string | null;
  selectedNode: UiNode | null;
  selectedXPath: string;
  tapping: boolean;
  onCopy: (label: string, value: string) => void;
  onTapCenter: () => void;
}

export function NodeDetailsPanel({
  activeSerial,
  selectedNode,
  selectedXPath,
  tapping,
  onCopy,
  onTapCenter,
}: NodeDetailsPanelProps) {
  const flags = selectedNode
    ? [
        { label: "clickable", active: selectedNode.clickable },
        { label: "enabled", active: selectedNode.enabled },
        { label: "focusable", active: selectedNode.focusable },
        { label: "focused", active: selectedNode.focused },
        { label: "scrollable", active: selectedNode.scrollable },
        { label: "selected", active: selectedNode.selected },
        { label: "checkable", active: selectedNode.checkable },
        { label: "checked", active: selectedNode.checked },
        { label: "password", active: selectedNode.password },
      ]
    : [];

  return (
    <>
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span>Node Details</span>
        {selectedNode && (
          <span className="font-mono text-[10px]">
            id: {selectedNode.id} · area:{" "}
            {Number.isFinite(nodeArea(selectedNode))
              ? `${nodeArea(selectedNode).toLocaleString()} px²`
              : "n/a"}
          </span>
        )}
      </div>

      {!selectedNode ? (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-zinc-400">
          Click a node on the screen or in the tree to inspect its attributes.
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-auto p-3 text-xs">
          {/* Summary Header */}
          <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/60">
            <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {shortClassName(selectedNode.className)}
            </div>
            <div className="mt-0.5 break-all font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
              {selectedNode.className}
            </div>
            {selectedNode.bounds && (
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-zinc-200 pt-2 text-[11px] dark:border-zinc-800">
                <div>
                  <span className="text-[10px] text-zinc-400">Size</span>
                  <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                    {selectedNode.bounds.width}×{selectedNode.bounds.height}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400">Center</span>
                  <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                    ({selectedNode.bounds.centerX}, {selectedNode.bounds.centerY})
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400">Origin</span>
                  <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                    ({selectedNode.bounds.left}, {selectedNode.bounds.top})
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onCopy("resource-id", selectedNode.resourceId)}
              disabled={!selectedNode.resourceId}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Copy className="h-3 w-3" />
              Copy resource-id
            </button>

            <button
              type="button"
              onClick={() => onCopy("bounds", selectedNode.boundsRaw)}
              disabled={!selectedNode.boundsRaw}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Copy className="h-3 w-3" />
              Copy bounds
            </button>

            <button
              type="button"
              onClick={() => onCopy("XPath", selectedXPath)}
              disabled={!selectedXPath}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Code2 className="h-3 w-3" />
              Copy XPath
            </button>

            <button
              type="button"
              onClick={onTapCenter}
              disabled={!activeSerial || !selectedNode.bounds || tapping}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-40"
            >
              {tapping ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Crosshair className="h-3 w-3" />
              )}
              Tap Center
            </button>
          </div>

          {/* Boolean Flag Badges */}
          <div>
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Flags
            </span>
            <div className="flex flex-wrap gap-1">
              {flags.map((f) => (
                <span
                  key={f.label}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    f.active
                      ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-400"
                      : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800/70 dark:text-zinc-500"
                  }`}
                >
                  {f.label}
                </span>
              ))}
            </div>
          </div>

          {/* Attributes List */}
          <div>
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Attributes
            </span>
            <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800/70 dark:border-zinc-800">
              {[
                { k: "resource-id", v: selectedNode.resourceId },
                { k: "text", v: selectedNode.text },
                { k: "content-desc", v: selectedNode.contentDesc },
                { k: "class", v: selectedNode.className },
                { k: "package", v: selectedNode.packageName },
                { k: "bounds", v: selectedNode.boundsRaw },
                { k: "index", v: String(selectedNode.index) },
                { k: "xpath", v: selectedXPath },
              ].map(({ k, v }) => (
                <div
                  key={k}
                  className="flex items-start justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="shrink-0 font-mono text-zinc-400">{k}</span>
                  <span
                    className={`break-all text-right font-mono ${
                      v
                        ? "text-zinc-800 dark:text-zinc-200"
                        : "italic text-zinc-300 dark:text-zinc-600"
                    }`}
                  >
                    {v || "(empty)"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
