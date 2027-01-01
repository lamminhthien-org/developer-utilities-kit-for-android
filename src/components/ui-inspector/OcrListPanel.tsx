import { Loader2, MapPin, Plus, ScanText, Search } from "lucide-react";
import type { OcrDetectionResult, OcrTextBox } from "../../lib/types";
import type { OcrModelChoice } from "../../store/uiInspector";

interface OcrListPanelProps {
  ocrModel: OcrModelChoice;
  ocrResult: OcrDetectionResult | null;
  filteredOcrBoxes: OcrTextBox[];
  selectedOcrId: string | null;
  ocrSearch: string;
  pickPointMode: boolean;
  scanningOcr: boolean;
  onChangeModel: (model: OcrModelChoice) => void;
  onTogglePickPoint: () => void;
  onSearchChange: (value: string) => void;
  onRunOcr: () => void;
  onSelectOcrBox: (id: string) => void;
  onHoverOcrBox: (id: string | null) => void;
  onAddOcrMapping: (box: OcrTextBox) => void;
}

export function OcrListPanel({
  ocrModel,
  ocrResult,
  filteredOcrBoxes,
  selectedOcrId,
  ocrSearch,
  pickPointMode,
  scanningOcr,
  onChangeModel,
  onTogglePickPoint,
  onSearchChange,
  onRunOcr,
  onSelectOcrBox,
  onHoverOcrBox,
  onAddOcrMapping,
}: OcrListPanelProps) {
  return (
    <>
      <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <select
            value={ocrModel}
            onChange={(e) => onChangeModel(e.target.value as OcrModelChoice)}
            disabled={scanningOcr}
            title="Choose bundled PaddleOCR recognition model"
            className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-800 outline-none focus:border-amber-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="latin">Latin Fast · 7.5 MB</option>
            <option value="vietnamese">Vietnamese · 59 MB</option>
          </select>
          <button
            type="button"
            onClick={onTogglePickPoint}
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
              pickPointMode
                ? "border-purple-500 bg-purple-600 text-white"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            <MapPin className="h-3 w-3" />
            {pickPointMode ? "Picking…" : "Pick Point"}
          </button>
        </div>
        {ocrResult && (
          <div className="flex items-center justify-between text-[10px] text-zinc-500 dark:text-zinc-400">
            <span className="truncate">{ocrResult.modelName}</span>
            <span className="shrink-0 font-mono">
              {ocrResult.boxes.length} texts · {ocrResult.elapsedMs} ms
            </span>
          </div>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={ocrSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter detected text…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-7 pr-6 text-xs text-zinc-900 outline-none focus:border-amber-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      </div>
      <div className="flex-1 space-y-1 overflow-auto p-1.5">
        {!ocrResult ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 p-4 text-center text-xs text-zinc-400">
            <ScanText className="h-6 w-6 opacity-50" />
            <p>
              Click <strong className="text-zinc-600 dark:text-zinc-300">Detect Text (OCR)</strong> to scan game UI text, or use <strong className="text-zinc-600 dark:text-zinc-300">Pick Point</strong> to pin icons manually.
            </p>
            <button
              type="button"
              onClick={onRunOcr}
              disabled={scanningOcr}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50"
            >
              {scanningOcr ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ScanText className="h-3.5 w-3.5" />
              )}
              Run OCR Scan
            </button>
          </div>
        ) : filteredOcrBoxes.length === 0 ? (
          <div className="p-4 text-center text-xs text-zinc-400">
            No OCR text matches your filter.
          </div>
        ) : (
          filteredOcrBoxes.map((box) => {
            const isSel = box.id === selectedOcrId;
            return (
              <div
                key={box.id}
                onClick={() => onSelectOcrBox(box.id)}
                onMouseEnter={() => onHoverOcrBox(box.id)}
                onMouseLeave={() => onHoverOcrBox(null)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                  isSel
                    ? "bg-amber-500/15 ring-1 ring-amber-500/35 dark:bg-amber-500/20"
                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                    {box.text}
                  </div>
                  <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    ({box.centerX}, {box.centerY}) ·{" "}
                    {Math.round(box.confidence * 100)}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddOcrMapping(box);
                  }}
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-purple-500/30 bg-purple-500/10 px-1.5 py-1 text-[10px] font-medium text-purple-700 hover:bg-purple-500/20 dark:text-purple-400"
                  title="Add to Input Map"
                >
                  <Plus className="h-3 w-3" />
                  Map
                </button>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
