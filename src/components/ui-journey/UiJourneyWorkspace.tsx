import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type DefaultEdgeOptions,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { UiSnapshot } from "../../lib/types";
import { useUiStore } from "../../store/ui";
import { useUiJourneyStore } from "../../store/uiJourney";
import { JourneyEdge } from "./JourneyEdge";
import { JourneyEmptyState } from "./JourneyEmptyState";
import { JourneyGuidelineView } from "./JourneyGuidelineView";
import { JourneyHistoryModal } from "./JourneyHistoryModal";
import { JourneyInspectorDrawer } from "./JourneyInspectorDrawer";
import { JourneySlideViewer } from "./JourneySlideViewer";
import { JourneyToolbar } from "./JourneyToolbar";
import { LiveScreenRecorder } from "./LiveScreenRecorder";
import { ScreenNode } from "./ScreenNode";
import {
  DEFAULT_JOURNEY_AUDIO,
  type JourneyAudioConfig,
} from "./journeyAudio";
import { buildJourneyGuide, type JourneyViewMode } from "./journeyGuide";
import { buildEdgeMarker, getActionColor } from "./journeyTransition";
import { useJourneyExports } from "./useJourneyExports";
import { useJourneyPersistence } from "./useJourneyPersistence";
import { useJourneyRecorder } from "./useJourneyRecorder";

interface UiJourneyWorkspaceProps {
  activeSerial: string | null;
  inspectorSnapshot: UiSnapshot | null;
}

const NODE_TYPES = { screenNode: ScreenNode };
const EDGE_TYPES = { journeyEdge: JourneyEdge };
const DEFAULT_EDGE_OPTIONS: DefaultEdgeOptions = {
  type: "journeyEdge",
  markerEnd: {
    type: MarkerType.ArrowClosed,
    width: 16,
    height: 16,
  },
};

function JourneyCanvasInner({
  activeSerial,
  inspectorSnapshot,
}: UiJourneyWorkspaceProps) {
  const theme = useUiStore((s) => s.theme);
  const { fitView } = useReactFlow();

  const journeyId = useUiJourneyStore((s) => s.journeyId);
  const journeyName = useUiJourneyStore((s) => s.journeyName);
  const nodes = useUiJourneyStore((s) => s.nodes);
  const edges = useUiJourneyStore((s) => s.edges);
  const currentScreenId = useUiJourneyStore((s) => s.currentScreenId);
  const navigationStack = useUiJourneyStore((s) => s.navigationStack);
  const selectedNodeId = useUiJourneyStore((s) => s.selectedNodeId);
  const selectedEdgeId = useUiJourneyStore((s) => s.selectedEdgeId);
  const settleDelayMs = useUiJourneyStore((s) => s.settleDelayMs);
  const mergeRevisitedScreens = useUiJourneyStore((s) => s.mergeRevisitedScreens);
  const drawBackEdges = useUiJourneyStore((s) => s.drawBackEdges);

  const onNodesChange = useUiJourneyStore((s) => s.onNodesChange);
  const onEdgesChange = useUiJourneyStore((s) => s.onEdgesChange);
  const connectNodes = useUiJourneyStore((s) => s.connectNodes);
  const setJourneyName = useUiJourneyStore((s) => s.setJourneyName);
  const updateNodeData = useUiJourneyStore((s) => s.updateNodeData);
  const updateEdgeData = useUiJourneyStore((s) => s.updateEdgeData);
  const setCurrentScreen = useUiJourneyStore((s) => s.setCurrentScreen);
  const selectNode = useUiJourneyStore((s) => s.selectNode);
  const selectEdge = useUiJourneyStore((s) => s.selectEdge);
  const deleteNode = useUiJourneyStore((s) => s.deleteNode);
  const deleteEdge = useUiJourneyStore((s) => s.deleteEdge);
  const setSettleDelayMs = useUiJourneyStore((s) => s.setSettleDelayMs);
  const setMergeRevisitedScreens = useUiJourneyStore(
    (s) => s.setMergeRevisitedScreens,
  );
  const setDrawBackEdges = useUiJourneyStore((s) => s.setDrawBackEdges);
  const autoLayout = useUiJourneyStore((s) => s.autoLayout);
  const resetJourney = useUiJourneyStore((s) => s.resetJourney);

  const recorder = useJourneyRecorder(activeSerial);

  const currentNode = useMemo(
    () => nodes.find((n) => n.id === currentScreenId) ?? null,
    [nodes, currentScreenId],
  );
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  );

  const renderedEdges = useMemo(
    () =>
      edges.map((e) => {
        const isSel = e.id === selectedEdgeId || Boolean(e.selected);
        const color = isSel
          ? "#0ea5e9"
          : getActionColor(e.data?.actionType ?? "tap");
        return { ...e, markerEnd: buildEdgeMarker(color) };
      }),
    [edges, selectedEdgeId],
  );

  const handleFitView = useCallback(() => {
    window.requestAnimationFrame(() => {
      void fitView({ padding: 0.18, duration: 260 });
    });
  }, [fitView]);

  const prevNodeCountRef = useRef(nodes.length);
  useEffect(() => {
    if (nodes.length > 0 && nodes.length !== prevNodeCountRef.current) {
      handleFitView();
    }
    prevNodeCountRef.current = nodes.length;
  }, [nodes.length, handleFitView]);

  const handleAutoLayout = useCallback(() => {
    autoLayout();
    handleFitView();
  }, [autoLayout, handleFitView]);

  const exportsApi = useJourneyExports(handleFitView);
  const persistence = useJourneyPersistence(handleFitView);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [viewMode, setViewMode] = useState<JourneyViewMode>("flowchart");
  const [slideStartIndex, setSlideStartIndex] = useState(0);
  const [slideAudio, setSlideAudio] = useState<JourneyAudioConfig>(
    DEFAULT_JOURNEY_AUDIO,
  );
  const customAudioUrlRef = useRef<string | null>(null);
  customAudioUrlRef.current = slideAudio.customUrl ?? null;

  useEffect(() => {
    return () => {
      if (customAudioUrlRef.current) {
        URL.revokeObjectURL(customAudioUrlRef.current);
      }
    };
  }, []);

  const guide = useMemo(
    () => buildJourneyGuide(journeyName, nodes, edges),
    [journeyName, nodes, edges],
  );

  const handleOpenSlides = useCallback((slideIndex = 0) => {
    setSlideStartIndex(slideIndex);
    setViewMode("slides");
  }, []);

  const handleFocusInFlowchart = useCallback(
    (nodeId: string, edgeId?: string | null) => {
      setViewMode("flowchart");
      if (edgeId) {
        selectEdge(edgeId);
      } else {
        selectNode(nodeId);
      }
      handleFitView();
    },
    [selectEdge, selectNode, handleFitView],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <JourneyToolbar
        activeSerial={activeSerial}
        hasNodes={nodes.length > 0}
        viewMode={viewMode}
        journeyName={journeyName}
        historyCount={persistence.historyItems.length}
        nodeCount={nodes.length}
        edgeCount={edges.length}
        isBusy={recorder.isBusy}
        exporting={exportsApi.exporting}
        exportProgress={exportsApi.exportProgress}
        settleDelayMs={settleDelayMs}
        mergeRevisitedScreens={mergeRevisitedScreens}
        drawBackEdges={drawBackEdges}
        onChangeViewMode={setViewMode}
        onChangeJourneyName={setJourneyName}
        onOpenHistory={() => {
          void persistence.refreshHistory();
          setHistoryOpen(true);
        }}
        onStartFresh={() => {
          setViewMode("flowchart");
          void recorder.handleStartFresh();
        }}
        onSetSettleDelayMs={setSettleDelayMs}
        onToggleMergeRevisited={setMergeRevisitedScreens}
        onToggleDrawBackEdges={setDrawBackEdges}
        onAutoLayout={handleAutoLayout}
        onFitView={handleFitView}
        onCopyMermaid={() => void exportsApi.handleCopyMermaid()}
        onExportPng={() => void exportsApi.handleExportPng()}
        onExportPdf={() => void exportsApi.handleExportPdf()}
        onExportSlidesPdf={() => void exportsApi.handleExportSlidesPdf()}
        onExportSlidesHtml={() => void exportsApi.handleExportSlidesHtml()}
        onExportVideo={() => void exportsApi.handleExportVideo(3, slideAudio)}
        onExportWhiteboard={exportsApi.handleExportWhiteboard}
        onExportJson={exportsApi.handleExportJson}
        onImportJson={(f) => void exportsApi.handleImportJson(f)}
        onReset={resetJourney}
      />

      {nodes.length === 0 ? (
        <JourneyEmptyState
          activeSerial={activeSerial}
          isBusy={recorder.isBusy}
          inspectorSnapshot={inspectorSnapshot}
          historyCount={persistence.historyItems.length}
          onStartFresh={() => void recorder.handleStartFresh()}
          onSeedFromInspector={(snap) =>
            void recorder.handleSeedFromInspector(snap)
          }
          onOpenHistory={() => {
            void persistence.refreshHistory();
            setHistoryOpen(true);
          }}
        />
      ) : viewMode === "guideline" ? (
        <JourneyGuidelineView
          guide={guide}
          exporting={exportsApi.exporting}
          exportProgress={exportsApi.exportProgress}
          onChangeJourneyName={setJourneyName}
          onUpdateNode={updateNodeData}
          onUpdateEdge={updateEdgeData}
          onOpenSlides={handleOpenSlides}
          onFocusInFlowchart={handleFocusInFlowchart}
          onExportSlidesPdf={() => void exportsApi.handleExportSlidesPdf()}
          onExportSlidesHtml={() => void exportsApi.handleExportSlidesHtml()}
          onExportVideo={() => void exportsApi.handleExportVideo(3, slideAudio)}
        />
      ) : viewMode === "slides" ? (
        <JourneySlideViewer
          guide={guide}
          theme={theme}
          initialSlideIndex={slideStartIndex}
          audio={slideAudio}
          exporting={exportsApi.exporting}
          exportProgress={exportsApi.exportProgress}
          onChangeAudio={setSlideAudio}
          onExportSlidesPdf={() => void exportsApi.handleExportSlidesPdf()}
          onExportSlidesHtml={() => void exportsApi.handleExportSlidesHtml()}
          onExportVideo={(sec) =>
            void exportsApi.handleExportVideo(sec, slideAudio)
          }
        />
      ) : (
        <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
          <LiveScreenRecorder
            activeSerial={activeSerial}
            currentNode={currentNode}
            navigationStack={navigationStack}
            nodes={nodes}
            busyLabel={recorder.busyLabel}
            onTap={recorder.handleTapOnScreen}
            onScroll={recorder.handleScrollOnScreen}
            onBack={recorder.handleHardwareBack}
            onHome={recorder.handleHardwareHome}
            onRefresh={() => void recorder.handleRecaptureCurrent()}
            onSelectStackNode={(id) => {
              setCurrentScreen(id);
              selectNode(id);
            }}
          />

          <div className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
            <ReactFlow
              nodes={nodes}
              edges={renderedEdges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={connectNodes}
              onNodeClick={(_, node) => selectNode(node.id)}
              onEdgeClick={(_, edge) => selectEdge(edge.id)}
              onPaneClick={() => {
                selectNode(null);
                selectEdge(null);
              }}
              forceColorMode={theme}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.2}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={18} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                style={{ width: 136, height: 90 }}
                nodeColor={(n) =>
                  n.data?.isCurrent ? "#10b981" : "#64748b"
                }
              />
            </ReactFlow>
          </div>

          <JourneyInspectorDrawer
            activeSerial={activeSerial}
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            nodes={nodes}
            isBusy={recorder.isBusy}
            onClose={() => {
              selectNode(null);
              selectEdge(null);
            }}
            onUpdateNode={updateNodeData}
            onUpdateEdge={updateEdgeData}
            onSetCurrentScreen={setCurrentScreen}
            onRecaptureNode={(id) => void recorder.handleRecaptureCurrent(id)}
            onDeleteNode={deleteNode}
            onDeleteEdge={deleteEdge}
            onRetapCoords={(x, y, label) =>
              void recorder.handleRetapCoords(x, y, label)
            }
            onRerunScroll={(scroll, label) =>
              void recorder.handleRerunScroll(scroll, label)
            }
            onSelectEdge={selectEdge}
          />
        </div>
      )}

      <JourneyHistoryModal
        open={historyOpen}
        activeJourneyId={journeyId}
        items={persistence.historyItems}
        totalBytes={persistence.totalBytes}
        loading={persistence.loadingHistory}
        onClose={() => setHistoryOpen(false)}
        onOpenJourney={(id) => {
          void persistence.handleOpenHistoryItem(id).then((ok) => {
            if (ok) setHistoryOpen(false);
          });
        }}
        onDeleteJourney={(id) => void persistence.handleDeleteHistoryItem(id)}
        onCleanupKeepLatest={(keep) =>
          void persistence.handleCleanupKeepLatest(keep)
        }
        onCleanupAll={() => void persistence.handleCleanupAll()}
      />
    </div>
  );
}

export function UiJourneyWorkspace(props: UiJourneyWorkspaceProps) {
  return (
    <ReactFlowProvider>
      <JourneyCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
