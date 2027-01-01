import { Crosshair, MapPin, Plus, Trash2 } from "lucide-react";
import type { InputMappingEntry, OcrTextBox } from "../../lib/types";

interface InputMappingPanelProps {
  activeSerial: string | null;
  tapping: boolean;
  selectedOcrBox: OcrTextBox | null;
  inputMappings: InputMappingEntry[];
  onCopy: (label: string, value: string) => void;
  onExportMappings: () => void;
  onClearMappings: () => void;
  onAddOcrMapping: (box: OcrTextBox) => void;
  onUpdateLabel: (id: string, label: string) => void;
  onRemoveMapping: (id: string) => void;
  onTapCoords: (x: number, y: number, label?: string) => void;
}

export function InputMappingPanel({
  activeSerial,
  tapping,
  selectedOcrBox,
  inputMappings,
  onCopy,
  onExportMappings,
  onClearMappings,
  onAddOcrMapping,
  onUpdateLabel,
  onRemoveMapping,
  onTapCoords,
}: InputMappingPanelProps) {
  return (
    <>
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-purple-500" />
          Input Mapping ({inputMappings.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onCopy("JSON", JSON.stringify(inputMappings, null, 2))
            }
            disabled={inputMappings.length === 0}
            className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            Copy JSON
          </button>
          <button
            type="button"
            onClick={onExportMappings}
            disabled={inputMappings.length === 0}
            className="rounded px-1.5 py-0.5 text-[10px] hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            Export
          </button>
          <button
            type="button"
            onClick={onClearMappings}
            disabled={inputMappings.length === 0}
            className="rounded px-1.5 py-0.5 text-[10px] text-rose-500 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-950/40"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-auto p-3 text-xs">
        {selectedOcrBox && (
          <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                  &ldquo;{selectedOcrBox.text}&rdquo;
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                  ({selectedOcrBox.centerX}, {selectedOcrBox.centerY}) · norm (
                  {selectedOcrBox.normX.toFixed(3)},{" "}
                  {selectedOcrBox.normY.toFixed(3)}) ·{" "}
                  {Math.round(selectedOcrBox.confidence * 100)}%
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onAddOcrMapping(selectedOcrBox)}
                className="inline-flex items-center justify-center gap-1 rounded-md bg-purple-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-purple-500"
              >
                <Plus className="h-3 w-3" />
                Add to Map
              </button>
              <button
                type="button"
                onClick={() =>
                  onTapCoords(
                    selectedOcrBox.centerX,
                    selectedOcrBox.centerY,
                    selectedOcrBox.text,
                  )
                }
                disabled={!activeSerial || tapping}
                className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Crosshair className="h-3 w-3" />
                Tap Center
              </button>
            </div>
          </div>
        )}

        {inputMappings.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-400 dark:border-zinc-700">
            Add detected OCR items or click <strong className="mx-1">Pick Point</strong> on the screen to build your touch input mapping list.
          </div>
        ) : (
          <div className="space-y-1.5">
            {inputMappings.map((m, idx) => (
              <div
                key={m.id}
                className="space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <div className="flex items-center gap-1.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-600 text-[10px] font-bold text-white">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={m.label}
                    onChange={(e) => onUpdateLabel(m.id, e.target.value)}
                    className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium text-zinc-900 outline-none focus:border-purple-500 focus:bg-white dark:text-zinc-100 dark:focus:bg-zinc-900"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveMapping(m.id)}
                    className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                    title="Remove mapping"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 pl-6">
                  <span className="font-mono text-[10px] text-zinc-500">
                    ({m.x}, {m.y}) · ({m.normX}, {m.normY})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onCopy("adb tap", `adb shell input tap ${m.x} ${m.y}`)
                      }
                      className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      adb
                    </button>
                    <button
                      type="button"
                      onClick={() => onTapCoords(m.x, m.y, m.label)}
                      disabled={!activeSerial || tapping}
                      className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      <Crosshair className="h-2.5 w-2.5" />
                      Tap
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
