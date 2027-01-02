import {
  ArrowRight,
  BookOpen,
  FileCode2,
  FileText,
  Film,
  GitBranch,
  Loader2,
  Presentation,
  StickyNote,
} from "lucide-react";
import { HotspotOverlay } from "./HotspotOverlay";
import type { GuideDocument } from "./journeyGuide";
import { getActionColor } from "./journeyTransition";
import type { JourneyEdgeData, JourneyScreenNodeData } from "./types";

interface JourneyGuidelineViewProps {
  guide: GuideDocument;
  exporting: boolean;
  exportProgress: { percent: number; label: string } | null;
  onChangeJourneyName: (name: string) => void;
  onUpdateNode: (id: string, patch: Partial<JourneyScreenNodeData>) => void;
  onUpdateEdge: (id: string, patch: Partial<JourneyEdgeData>) => void;
  onOpenSlides: (slideIndex?: number) => void;
  onFocusInFlowchart: (nodeId: string, edgeId?: string | null) => void;
  onExportSlidesPdf: () => void;
  onExportSlidesHtml: () => void;
  onExportVideo: () => void;
}

export function JourneyGuidelineView({
  guide,
  exporting,
  exportProgress,
  onChangeJourneyName,
  onUpdateNode,
  onUpdateEdge,
  onOpenSlides,
  onFocusInFlowchart,
  onExportSlidesPdf,
  onExportSlidesHtml,
  onExportVideo,
}: JourneyGuidelineViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      {/* Guide Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={guide.title}
              onChange={(e) => onChangeJourneyName(e.target.value)}
              placeholder="Guideline title…"
              className="w-full max-w-md bg-transparent text-sm font-bold text-zinc-900 outline-none focus:underline dark:text-zinc-100"
            />
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {guide.steps.length} step{guide.steps.length === 1 ? "" : "s"} ·{" "}
              {guide.screenCount} screen{guide.screenCount === 1 ? "" : "s"}
              {guide.packageName ? ` · ${guide.packageName}` : ""}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenSlides(0)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500"
          >
            <Presentation className="h-3.5 w-3.5" />
            Present Slides
          </button>
          <button
            type="button"
            onClick={onExportSlidesPdf}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileText className="h-3.5 w-3.5 text-rose-500" />
            Slides PDF
          </button>
          <button
            type="button"
            onClick={onExportSlidesHtml}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileCode2 className="h-3.5 w-3.5 text-sky-500" />
            HTML Deck
          </button>
          <button
            type="button"
            onClick={onExportVideo}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-500/20 disabled:opacity-50 dark:text-violet-300"
          >
            {exporting && exportProgress ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            {exporting && exportProgress
              ? `${exportProgress.label} (${exportProgress.percent}%)`
              : "Export Video"}
          </button>
        </div>
      </div>

      {/* Step Cards List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <div className="mx-auto flex max-w-4xl flex-col gap-4">
          {guide.steps.map((step) => {
            const snap = step.sourceNode.data.snapshot;
            const aspect =
              snap.screenWidth > 0 && snap.screenHeight > 0
                ? snap.screenWidth / snap.screenHeight
                : 9 / 19;
            const badgeColor =
              step.actionType === "finish"
                ? "#10b981"
                : getActionColor(step.actionType);

            return (
              <div
                key={step.id}
                className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row dark:border-zinc-800 dark:bg-zinc-900/70"
              >
                {/* Annotated Phone Screenshot */}
                <div className="flex shrink-0 items-center justify-center rounded-xl bg-zinc-100 p-3 dark:bg-zinc-950">
                  <div
                    className="relative h-[240px] max-w-[160px] overflow-hidden rounded-lg bg-black shadow-md"
                    style={{ aspectRatio: `${aspect}` }}
                  >
                    <img
                      src={snap.screenDataUrl}
                      alt={step.sourceNode.data.title}
                      className="block h-full w-full object-contain"
                    />
                    {step.hotspot &&
                      snap.screenWidth > 0 &&
                      snap.screenHeight > 0 && (
                        <svg
                          viewBox={`0 0 ${snap.screenWidth} ${snap.screenHeight}`}
                          className="pointer-events-none absolute inset-0 h-full w-full"
                        >
                          <HotspotOverlay
                            hotspots={[step.hotspot]}
                            screenWidth={snap.screenWidth}
                            compact
                          />
                        </svg>
                      )}
                  </div>
                </div>

                {/* Step Details & Inline Editing */}
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-bold text-white"
                          style={{ backgroundColor: badgeColor }}
                        >
                          Step {step.index}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                          style={{
                            backgroundColor: `${badgeColor}1f`,
                            color: badgeColor,
                          }}
                        >
                          {step.actionBadge}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {step.sourceNode.data.title}
                          {step.targetNode &&
                            step.targetNode.id !== step.sourceNode.id && (
                              <>
                                <ArrowRight className="h-3 w-3" />
                                {step.targetNode.data.title}
                              </>
                            )}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenSlides(step.index)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          title="Preview this step as a slide"
                        >
                          <Presentation className="h-3 w-3" />
                          Slide
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onFocusInFlowchart(
                              step.sourceNode.id,
                              step.edge?.id ?? null,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          title="Inspect this step in Flowchart view"
                        >
                          <GitBranch className="h-3 w-3" />
                          Graph
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={
                        step.edge
                          ? (step.edge.data?.label ?? "")
                          : (step.sourceNode.data.resultLabel ?? "")
                      }
                      onChange={(e) => {
                        if (step.edge) {
                          onUpdateEdge(step.edge.id, { label: e.target.value });
                        } else {
                          onUpdateNode(step.sourceNode.id, {
                            resultLabel: e.target.value,
                          });
                        }
                      }}
                      className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-base font-semibold text-zinc-900 outline-none hover:border-zinc-200 focus:border-emerald-500 focus:bg-zinc-50 dark:text-zinc-100 dark:hover:border-zinc-700 dark:focus:bg-zinc-950"
                      placeholder={step.instruction}
                    />

                    <div className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/70">
                      <StickyNote className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <textarea
                        rows={2}
                        value={
                          step.edge
                            ? (step.edge.data?.note ?? "")
                            : step.sourceNode.data.note
                        }
                        onChange={(e) => {
                          if (step.edge) {
                            onUpdateEdge(step.edge.id, { note: e.target.value });
                          } else {
                            onUpdateNode(step.sourceNode.id, {
                              note: e.target.value,
                            });
                          }
                        }}
                        placeholder="Add a helpful tip or explanation for this step (appears in Slides & Video)…"
                        className="w-full resize-none bg-transparent text-xs text-zinc-700 outline-none placeholder:text-zinc-400 dark:text-zinc-300 dark:placeholder:text-zinc-500"
                      />
                    </div>
                  </div>

                  {step.edge?.data?.elementMeta?.xpath && (
                    <div className="truncate font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                      Target: {step.edge.data.elementMeta.xpath}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
