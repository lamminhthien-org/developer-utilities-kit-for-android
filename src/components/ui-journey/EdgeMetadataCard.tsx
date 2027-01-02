import { Copy } from "lucide-react";
import { shortClassName } from "../ui-inspector/treeUtils";
import type { JourneyEdgeData } from "./types";

interface EdgeMetadataCardProps {
  data: JourneyEdgeData;
  onCopy: (label: string, value: string) => void;
}

export function EdgeMetadataCard({ data, onCopy }: EdgeMetadataCardProps) {
  if (data.scroll) {
    return (
      <div className="space-y-1 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-2.5 text-[11px] dark:bg-cyan-950/30">
        <div className="flex justify-between">
          <span className="text-zinc-500">Swipe Vector</span>
          <span className="font-mono font-medium text-cyan-600 dark:text-cyan-400">
            ({data.scroll.x1}, {data.scroll.y1}) → ({data.scroll.x2},{" "}
            {data.scroll.y2})
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Duration</span>
          <span className="font-mono text-zinc-700 dark:text-zinc-300">
            {data.scroll.durationMs} ms ({data.scroll.direction})
          </span>
        </div>
      </div>
    );
  }

  if (data.x === undefined || data.y === undefined) return null;

  const meta = data.elementMeta;
  return (
    <div className="space-y-1 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="flex justify-between">
        <span className="text-zinc-500">Coordinates</span>
        <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
          ({data.x}, {data.y})
        </span>
      </div>
      {data.normX !== undefined && data.normY !== undefined && (
        <div className="flex justify-between">
          <span className="text-zinc-500">Normalized</span>
          <span className="font-mono text-zinc-700 dark:text-zinc-300">
            ({data.normX}, {data.normY})
          </span>
        </div>
      )}
      {meta?.className && (
        <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
          <div className="text-[10px] text-zinc-500">Class / View</div>
          <div className="font-medium text-zinc-900 dark:text-zinc-100">
            {shortClassName(meta.className)}
          </div>
          <div className="break-all font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            {meta.className}
          </div>
        </div>
      )}
      {meta?.xpath && (
        <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-500">XPath</span>
            <button
              type="button"
              onClick={() => onCopy("XPath", meta.xpath)}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
            >
              <Copy className="h-2.5 w-2.5" />
              Copy
            </button>
          </div>
          <div className="break-all font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
            {meta.xpath}
          </div>
        </div>
      )}
      {meta?.contentDesc && (
        <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
          <div className="text-[10px] text-zinc-500">Content Desc</div>
          <div className="text-zinc-800 dark:text-zinc-200">
            {meta.contentDesc}
          </div>
        </div>
      )}
      {meta?.boundsRaw && (
        <div className="flex justify-between border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
          <span className="text-zinc-500">Bounds</span>
          <span className="font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
            {meta.boundsRaw}
          </span>
        </div>
      )}
      {meta?.resourceId && (
        <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
          <div className="text-[10px] text-zinc-500">Resource ID</div>
          <div className="break-all font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
            {meta.resourceId}
          </div>
        </div>
      )}
      {meta?.text && (
        <div className="border-t border-zinc-200/70 pt-1 dark:border-zinc-800">
          <div className="text-[10px] text-zinc-500">Element Text</div>
          <div className="text-zinc-800 dark:text-zinc-200">{meta.text}</div>
        </div>
      )}
    </div>
  );
}
