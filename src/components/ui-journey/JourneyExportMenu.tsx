import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FileText,
  Film,
  Loader2,
  PenTool,
  Presentation,
} from "lucide-react";

interface JourneyExportMenuProps {
  disabled: boolean;
  exporting: boolean;
  exportProgress: { percent: number; label: string } | null;
  onExportSlidesPdf: () => void;
  onExportSlidesHtml: () => void;
  onExportVideo: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  onExportWhiteboard: () => void;
  onExportJson: () => void;
  onCopyMermaid: () => void;
}

export function JourneyExportMenu({
  disabled,
  exporting,
  exportProgress,
  onExportSlidesPdf,
  onExportSlidesHtml,
  onExportVideo,
  onExportPng,
  onExportPdf,
  onExportWhiteboard,
  onExportJson,
  onCopyMermaid,
}: JourneyExportMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled || exporting}
        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-400"
        title="Export as Video Guideline, Slide Deck, High-Res PNG, PDF, Whiteboard, JSON, or Mermaid"
      >
        {exporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        {exporting && exportProgress
          ? `${exportProgress.percent}%`
          : "Export"}
        <ChevronDown className="h-3 w-3 opacity-70" />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-60 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Step-by-Step Guideline
          </div>
          <button
            type="button"
            onClick={() => run(onExportVideo)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Film className="h-4 w-4 shrink-0 text-violet-500" />
            <div>
              <div className="font-medium">Video Guideline (WebM)</div>
              <div className="text-[10px] text-zinc-500">Animated HD step walkthrough</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => run(onExportSlidesPdf)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Presentation className="h-4 w-4 shrink-0 text-emerald-500" />
            <div>
              <div className="font-medium">Slide Deck (PDF)</div>
              <div className="text-[10px] text-zinc-500">16:9 widescreen step slides</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => run(onExportSlidesHtml)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileCode2 className="h-4 w-4 shrink-0 text-sky-500" />
            <div>
              <div className="font-medium">Interactive Slides (HTML)</div>
              <div className="text-[10px] text-zinc-500">Shareable standalone web deck</div>
            </div>
          </button>

          <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Flowchart &amp; Data
          </div>
          <button
            type="button"
            onClick={() => run(onExportPng)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <FileImage className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>Flowchart Image (PNG)</span>
          </button>
          <button
            type="button"
            onClick={() => run(onExportPdf)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-rose-500" />
            <span>Flowchart + XPath (PDF)</span>
          </button>
          <button
            type="button"
            onClick={() => run(onExportWhiteboard)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <PenTool className="h-3.5 w-3.5 shrink-0 text-violet-500" />
            <span>Whiteboard (.excalidraw)</span>
          </button>
          <button
            type="button"
            onClick={() => run(onExportJson)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-500" />
            <span>Save Journey JSON</span>
          </button>
          <button
            type="button"
            onClick={() => run(onCopyMermaid)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>Copy Mermaid Markdown</span>
          </button>
        </div>
      )}
    </div>
  );
}
