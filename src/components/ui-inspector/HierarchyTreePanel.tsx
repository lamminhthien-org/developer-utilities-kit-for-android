import type { MutableRefObject } from "react";
import {
  ChevronDown,
  ChevronRight,
  FolderTree,
  MousePointerClick,
  Search,
  X,
} from "lucide-react";
import {
  shortClassName,
  shortResourceId,
  type FlatNode,
} from "./treeUtils";

interface HierarchyTreePanelProps {
  visibleTreeRows: FlatNode[];
  expandedIds: Set<string>;
  matchedIds: Set<string>;
  selectedId: string | null;
  hoveredId: string | null;
  search: string;
  clickableOnly: boolean;
  isFiltering: boolean;
  treeItemRefs: MutableRefObject<Map<string, HTMLDivElement>>;
  onSearchChange: (value: string) => void;
  onToggleClickableOnly: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (nodeId: string) => void;
  onHoverNode: (nodeId: string | null) => void;
}

export function HierarchyTreePanel({
  visibleTreeRows,
  expandedIds,
  matchedIds,
  selectedId,
  hoveredId,
  search,
  clickableOnly,
  isFiltering,
  treeItemRefs,
  onSearchChange,
  onToggleClickableOnly,
  onExpandAll,
  onCollapseAll,
  onToggleExpand,
  onSelectNode,
  onHoverNode,
}: HierarchyTreePanelProps) {
  return (
    <>
      <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
        <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-1.5">
            <FolderTree className="h-3.5 w-3.5" />
            View Hierarchy
            {isFiltering && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                {matchedIds.size} match{matchedIds.size === 1 ? "" : "es"}
              </span>
            )}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onExpandAll}
              className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              Expand
            </button>
            <button
              type="button"
              onClick={onCollapseAll}
              className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              Collapse
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter text, id, class, desc…"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-7 pr-6 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleClickableOnly}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
              clickableOnly
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
            }`}
            title="Show only clickable nodes"
          >
            <MousePointerClick className="h-3 w-3" />
            Clickable
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-1.5 font-mono text-[11px]">
        {visibleTreeRows.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center p-4 text-center font-sans text-xs text-zinc-400">
            No nodes match the current filter.
          </div>
        ) : (
          visibleTreeRows.map(({ node, depth }) => {
            const hasChildren = node.children.length > 0;
            const isExpanded = isFiltering || expandedIds.has(node.id);
            const isSelected = node.id === selectedId;
            const isHovered = node.id === hoveredId;
            const isMatch = isFiltering && matchedIds.has(node.id);

            return (
              <div
                key={node.id}
                ref={(el) => {
                  if (el) {
                    treeItemRefs.current.set(node.id, el);
                  } else {
                    treeItemRefs.current.delete(node.id);
                  }
                }}
                onClick={() => onSelectNode(node.id)}
                onMouseEnter={() => onHoverNode(node.id)}
                onMouseLeave={() => onHoverNode(null)}
                style={{ paddingLeft: `${depth * 14 + 4}px` }}
                className={`flex cursor-pointer items-center gap-1 rounded-md py-1 pr-2 transition-colors ${
                  isSelected
                    ? "bg-emerald-500/15 text-emerald-900 ring-1 ring-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-100"
                    : isHovered
                      ? "bg-sky-500/10 dark:bg-sky-500/15"
                      : "hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasChildren) onToggleExpand(node.id);
                  }}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                    hasChildren
                      ? "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      : "invisible"
                  }`}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                </button>

                <span
                  className={`shrink-0 font-semibold ${
                    isMatch
                      ? "text-emerald-600 dark:text-emerald-400"
                      : node.clickable
                        ? "text-zinc-900 dark:text-zinc-100"
                        : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {shortClassName(node.className)}
                </span>

                {node.resourceId && (
                  <span className="truncate text-[10px] text-emerald-600 dark:text-emerald-400">
                    #{shortResourceId(node.resourceId)}
                  </span>
                )}

                {node.text && (
                  <span className="truncate text-[10px] text-amber-700 dark:text-amber-400">
                    &ldquo;{node.text}&rdquo;
                  </span>
                )}

                {!node.text && node.contentDesc && (
                  <span className="truncate text-[10px] text-sky-600 dark:text-sky-400">
                    [{node.contentDesc}]
                  </span>
                )}

                {node.clickable && (
                  <span
                    className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                    title="clickable"
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
