import { useState } from "react";
import {
  Camera,
  FolderTree,
  GitBranch,
  Layers,
  Loader2,
  ScanText,
  Smartphone,
} from "lucide-react";
import { UiCodeGeneratorModal } from "../components/UiCodeGeneratorModal";
import { HierarchyTreePanel } from "../components/ui-inspector/HierarchyTreePanel";
import { InputMappingPanel } from "../components/ui-inspector/InputMappingPanel";
import { InspectorToolbar } from "../components/ui-inspector/InspectorToolbar";
import { NodeDetailsPanel } from "../components/ui-inspector/NodeDetailsPanel";
import { OcrListPanel } from "../components/ui-inspector/OcrListPanel";
import { ScreenCanvasPanel } from "../components/ui-inspector/ScreenCanvasPanel";
import { useInspectorActions } from "../components/ui-inspector/useInspectorActions";
import { useInspectorView } from "../components/ui-inspector/useInspectorView";
import { UiJourneyWorkspace } from "../components/ui-journey/UiJourneyWorkspace";
import { useDevicesStore } from "../store/devices";
import { useUiJourneyStore } from "../store/uiJourney";

type UiInspectorTab = "inspector" | "journey";

export function UiInspectorPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const journeyNodeCount = useUiJourneyStore((s) => s.nodes.length);
  const [activeTab, setActiveTab] = useState<UiInspectorTab>("inspector");
  const [generatorOpen, setGeneratorOpen] = useState(false);

  const view = useInspectorView(activeSerial);

  const {
    capturing,
    scanningOcr,
    tapping,
    updatingFlags,
    handleCapture,
    handleToggleLayoutBounds,
    handleChangeOverdraw,
    handleExportXml,
    handleCopy,
    handleTapCoords,
    handleRunOcr,
    handleAddOcrMapping,
    handleExportMappingsJson,
  } = useInspectorActions({
    activeSerial,
    snapshot: view.snapshot,
    debugFlags: view.debugFlags,
    ocrModel: view.ocrModel,
    inputMappings: view.inputMappings,
    setSnapshot: view.setSnapshot,
    setDebugFlags: view.setDebugFlags,
    setSelectedId: view.setSelectedId,
    setExpandedIds: view.setExpandedIds,
    setInspectorMode: view.setInspectorMode,
    setOcrResult: view.setOcrResult,
    addInputMapping: view.addInputMapping,
    setHoveredId: view.setHoveredId,
    setHoveredOcrId: view.setHoveredOcrId,
  });

  const handleTapCenter = async () => {
    if (!view.selectedNode?.bounds) return;
    await handleTapCoords(
      view.selectedNode.bounds.centerX,
      view.selectedNode.bounds.centerY,
    );
  };

  return (
    <div
      className={`flex h-full min-w-0 flex-col gap-3 p-5 ${
        activeTab === "journey" ? "overflow-hidden" : "overflow-y-auto"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
        <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900/80">
          <button
            type="button"
            onClick={() => setActiveTab("inspector")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "inspector"
                ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:ring-zinc-700"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Layout Inspector
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("journey")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "journey"
                ? "bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-500/30 dark:bg-zinc-800 dark:text-emerald-400 dark:ring-emerald-500/40"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            User Journey (Flow)
            {journeyNodeCount > 0 && (
              <span className="rounded-full bg-emerald-500/15 px-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                {journeyNodeCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === "journey" ? (
        <UiJourneyWorkspace
          activeSerial={activeSerial}
          inspectorSnapshot={view.snapshot}
        />
      ) : (
        <>
          <InspectorToolbar
            activeSerial={activeSerial}
            snapshot={view.snapshot}
            debugFlags={view.debugFlags}
            capturing={capturing}
            scanningOcr={scanningOcr}
            updatingFlags={updatingFlags}
            onCapture={() => void handleCapture()}
            onRunOcr={() => void handleRunOcr()}
            onToggleLayoutBounds={() => void handleToggleLayoutBounds()}
            onChangeOverdraw={(mode) => void handleChangeOverdraw(mode)}
            onOpenGenerator={() => setGeneratorOpen(true)}
            onCopyXml={() => void handleCopy("XML", view.snapshot?.rawXml ?? "")}
            onExportXml={handleExportXml}
          />

          {!view.snapshot ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
            <Smartphone className="h-6 w-6" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {activeSerial
              ? "Ready to inspect UI hierarchy"
              : "No active device selected"}
          </h2>
          <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? "Click Capture UI to take a screenshot and dump the live view tree from your device."
              : "Connect or select an Android device from the top bar to start inspecting layouts."}
          </p>
          <button
            type="button"
            onClick={() => void handleCapture()}
            disabled={capturing || !activeSerial}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            {capturing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            Capture UI
          </button>
        </div>
      ) : (
        <div className="grid min-h-[420px] min-w-0 flex-1 grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-12">
          <ScreenCanvasPanel
            snapshot={view.snapshot}
            inspectorMode={view.inspectorMode}
            showOverlayBoxes={view.showOverlayBoxes}
            pickPointMode={view.pickPointMode}
            flatNodes={view.flatNodes}
            selectedId={view.selectedId}
            hoveredId={view.hoveredId}
            selectedNode={view.selectedNode}
            hoveredNode={view.hoveredNode}
            ocrResult={view.ocrResult}
            selectedOcrId={view.selectedOcrId}
            hoveredOcrId={view.hoveredOcrId}
            hoveredOcrBox={view.hoveredOcrBox}
            inputMappings={view.inputMappings}
            svgRef={view.svgRef}
            onToggleOverlayBoxes={() => view.setShowOverlayBoxes((v) => !v)}
            onMouseMove={view.handleCanvasMouseMove}
            onMouseLeave={() => view.setHoveredId(null)}
            onClick={view.handleCanvasClick}
          />

          <div className="flex min-h-[320px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center gap-1 border-b border-zinc-200 bg-zinc-50/70 p-1.5 dark:border-zinc-800 dark:bg-zinc-950/40">
              <button
                type="button"
                onClick={() => {
                  view.setInspectorMode("hierarchy");
                  view.setPickPointMode(false);
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  view.inspectorMode === "hierarchy"
                    ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:ring-zinc-700"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <FolderTree className="h-3.5 w-3.5" />
                Hierarchy
              </button>
              <button
                type="button"
                onClick={() => view.setInspectorMode("ocr")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  view.inspectorMode === "ocr"
                    ? "bg-white text-amber-700 shadow-sm ring-1 ring-amber-500/30 dark:bg-zinc-800 dark:text-amber-400 dark:ring-amber-500/40"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <ScanText className="h-3.5 w-3.5" />
                OCR & Map
                {view.inputMappings.length > 0 && (
                  <span className="rounded-full bg-purple-500/15 px-1.5 text-[10px] font-semibold text-purple-700 dark:text-purple-400">
                    {view.inputMappings.length}
                  </span>
                )}
              </button>
            </div>

            {view.inspectorMode === "hierarchy" ? (
              <HierarchyTreePanel
                visibleTreeRows={view.visibleTreeRows}
                expandedIds={view.expandedIds}
                matchedIds={view.matchedIds}
                selectedId={view.selectedId}
                hoveredId={view.hoveredId}
                search={view.search}
                clickableOnly={view.clickableOnly}
                isFiltering={view.isFiltering}
                treeItemRefs={view.treeItemRefs}
                onSearchChange={view.setSearch}
                onToggleClickableOnly={() =>
                  view.setClickableOnly((v) => !v)
                }
                onExpandAll={view.handleExpandAll}
                onCollapseAll={view.handleCollapseAll}
                onToggleExpand={view.toggleExpand}
                onSelectNode={(id) => view.selectNode(id, false)}
                onHoverNode={view.setHoveredId}
              />
            ) : (
              <OcrListPanel
                ocrModel={view.ocrModel}
                ocrResult={view.ocrResult}
                filteredOcrBoxes={view.filteredOcrBoxes}
                selectedOcrId={view.selectedOcrId}
                ocrSearch={view.ocrSearch}
                pickPointMode={view.pickPointMode}
                scanningOcr={scanningOcr}
                onChangeModel={view.setOcrModel}
                onTogglePickPoint={() => view.setPickPointMode((v) => !v)}
                onSearchChange={view.setOcrSearch}
                onRunOcr={() => void handleRunOcr()}
                onSelectOcrBox={view.setSelectedOcrId}
                onHoverOcrBox={view.setHoveredOcrId}
                onAddOcrMapping={handleAddOcrMapping}
              />
            )}
          </div>

          <div className="flex min-h-[320px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            {view.inspectorMode === "ocr" ? (
              <InputMappingPanel
                activeSerial={activeSerial}
                tapping={tapping}
                selectedOcrBox={view.selectedOcrBox}
                inputMappings={view.inputMappings}
                onCopy={(label, value) => void handleCopy(label, value)}
                onExportMappings={handleExportMappingsJson}
                onClearMappings={view.clearInputMappings}
                onAddOcrMapping={handleAddOcrMapping}
                onUpdateLabel={view.updateInputMappingLabel}
                onRemoveMapping={view.removeInputMapping}
                onTapCoords={(x, y, label) => void handleTapCoords(x, y, label)}
              />
            ) : (
              <NodeDetailsPanel
                activeSerial={activeSerial}
                selectedNode={view.selectedNode}
                selectedXPath={view.selectedXPath}
                tapping={tapping}
                onCopy={(label, value) => void handleCopy(label, value)}
                onTapCenter={() => void handleTapCenter()}
              />
            )}
          </div>
        </div>
      )}
        </>
      )}

      {activeTab === "inspector" && view.snapshot && (
        <UiCodeGeneratorModal
          open={generatorOpen}
          snapshot={view.snapshot}
          activeSerial={activeSerial}
          onClose={() => setGeneratorOpen(false)}
        />
      )}
    </div>
  );
}
