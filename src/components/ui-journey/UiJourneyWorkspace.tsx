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
import { Camera, Clock, GitBranch, Loader2, Sparkles } from "lucide-react";
import type { UiSnapshot } from "../../lib/types";
import { useUiStore } from "../../store/ui";
import { useUiJourneyStore } from "../../store/uiJourney";
import { JourneyEdge } from "./JourneyEdge";
import { JourneyHistoryModal } from "./JourneyHistoryModal";
import { JourneyInspectorDrawer } from "./JourneyInspectorDrawer";
import { JourneyToolbar } from "./JourneyToolbar";
import { LiveScreenRecorder } from "./LiveScreenRecorder";
import { ScreenNode } from "./ScreenNode";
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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <JourneyToolbar
        activeSerial={activeSerial}
        hasNodes={nodes.length > 0}
        journeyName={journeyName}
        historyCount={persistence.historyItems.length}
        nodeCount={nodes.length}
        edgeCount={edges.length}
        isBusy={recorder.isBusy}
        exporting={exportsApi.exporting}
        settleDelayMs={settleDelayMs}
        mergeRevisitedScreens={mergeRevisitedScreens}
        drawBackEdges={drawBackEdges}
        onChangeJourneyName={setJourneyName}
        onOpenHistory={() => {
          void persistence.refreshHistory();
          setHistoryOpen(true);
        }}
        onStartFresh={() => void recorder.handleStartFresh()}
        onSetSettleDelayMs={setSettleDelayMs}
        onToggleMergeRevisited={setMergeRevisitedScreens}
        onToggleDrawBackEdges={setDrawBackEdges}
        onAutoLayout={handleAutoLayout}
        onFitView={handleFitView}
        onCopyMermaid={() => void exportsApi.handleCopyMermaid()}
        onExportPng={() => void exportsApi.handleExportPng()}
        onExportPdf={() => void exportsApi.handleExportPdf()}
        onExportWhiteboard={exportsApi.handleExportWhiteboard}
        onExportJson={exportsApi.handleExportJson}
        onImportJson={(f) => void exportsApi.handleImportJson(f)}
        onReset={resetJourney}
      />

      {nodes.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <GitBranch className="h-6 w-6" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Interactive UI Journey Flowchart
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
            Capture your starting screen, then click buttons or drag to scroll
            directly on the live preview. Each action captures coordinates,
            XPath, and transitions into a labeled flowchart. Press{" "}
            <strong className="text-amber-600 dark:text-amber-400">Back</strong>{" "}
            anytime to return to a previous screen and branch into new paths.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void recorder.handleStartFresh()}
              disabled={recorder.isBusy || !activeSerial}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
            >
              {recorder.isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              Capture Start Screen
            </button>
            {inspectorSnapshot && (
              <button
                type="button"
                onClick={() =>
                  void recorder.handleSeedFromInspector(inspectorSnapshot)
                }
                disabled={recorder.isBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Use Current Inspector Snapshot
              </button>
            )}
            {persistence.historyItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  void persistence.refreshHistory();
                  setHistoryOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Clock className="h-3.5 w-3.5 text-emerald-500" />
                Open History ({persistence.historyItems.length})
              </button>
            )}
          </div>
        </div>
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
