import type { Connection, OnEdgesChange, OnNodesChange } from "@xyflow/react";
import { create } from "zustand";
import type { TopActivityInfo, UiSnapshot } from "../lib/types";
import {
  applyTransitionToGraph,
  createInitialScreenNode,
  createManualJourneyEdge,
  markCurrentScreen,
  type RecordTransitionInput,
  type RecordTransitionResult,
} from "../components/ui-journey/journeyTransition";
import { sanitizeImportedJourney } from "../components/ui-journey/journeyIo";
import { setLastActiveJourneyId } from "../components/ui-journey/journeyStorage";
import {
  autoLayoutJourneyGraph,
  collapseStackDuplicates,
  computeScreenFingerprint,
  stripRawXml,
} from "../components/ui-journey/journeyUtils";
import type {
  JourneyEdge,
  JourneyEdgeData,
  JourneyExportPayload,
  JourneyNode,
  JourneyScreenNodeData,
} from "../components/ui-journey/types";

interface UiJourneyState {
  journeyId: string | null;
  journeyName: string;
  journeyCreatedAt: string | null;
  nodes: JourneyNode[];
  edges: JourneyEdge[];
  currentScreenId: string | null;
  navigationStack: string[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  stepCounter: number;
  settleDelayMs: number;
  mergeRevisitedScreens: boolean;
  drawBackEdges: boolean;

  onNodesChange: OnNodesChange<JourneyNode>;
  onEdgesChange: OnEdgesChange<JourneyEdge>;
  connectNodes: (connection: Connection) => void;
  startJourney: (snapshot: UiSnapshot, topActivity: TopActivityInfo | null) => string;
  recordTransition: (input: RecordTransitionInput) => RecordTransitionResult;
  recaptureNodeSnapshot: (
    nodeId: string,
    snapshot: UiSnapshot,
    topActivity: TopActivityInfo | null,
  ) => void;
  updateNodeData: (
    nodeId: string,
    patch: Partial<Pick<JourneyScreenNodeData, "title" | "note">>,
  ) => void;
  updateEdgeData: (
    edgeId: string,
    patch: Partial<Pick<JourneyEdgeData, "label" | "note">>,
  ) => void;
  setCurrentScreen: (nodeId: string) => void;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  deleteNode: (nodeId: string) => void;
  deleteEdge: (edgeId: string) => void;
  setSettleDelayMs: (ms: number) => void;
  setMergeRevisitedScreens: (enabled: boolean) => void;
  setDrawBackEdges: (enabled: boolean) => void;
  setJourneyName: (name: string) => void;
  loadSavedJourney: (
    id: string,
    name: string,
    createdAt: string,
    payload: JourneyExportPayload,
  ) => void;
  autoLayout: () => void;
  importJourney: (payload: JourneyExportPayload) => void;
  resetJourney: () => void;
}

function removeNodesAndCleanup(
  state: UiJourneyState,
  removedNodeIds: Set<string>,
  appliedNodes?: JourneyNode[],
): Partial<UiJourneyState> {
  const removedEdgeIds = new Set(
    state.edges
      .filter((e) => removedNodeIds.has(e.source) || removedNodeIds.has(e.target))
      .map((e) => e.id),
  );
  const baseNodes = appliedNodes ?? state.nodes.filter((n) => !removedNodeIds.has(n.id));
  const cleanedNodes = baseNodes.map((n) => ({
    ...n,
    data: {
      ...n.data,
      hotspots: n.data.hotspots.filter((h) => !removedEdgeIds.has(h.edgeId)),
    },
  }));
  const filteredStack = collapseStackDuplicates(
    state.navigationStack.filter((id) => !removedNodeIds.has(id)),
  );
  const nextCurrent =
    state.currentScreenId && removedNodeIds.has(state.currentScreenId)
      ? (filteredStack[filteredStack.length - 1] ?? cleanedNodes[0]?.id ?? null)
      : state.currentScreenId;
  const nextStack =
    filteredStack.length > 0
      ? filteredStack
      : nextCurrent
        ? [nextCurrent]
        : [];
  return {
    nodes: markCurrentScreen(cleanedNodes, nextCurrent),
    edges: state.edges.filter((e) => !removedEdgeIds.has(e.id)),
    currentScreenId: nextCurrent,
    navigationStack: nextStack,
    selectedNodeId:
      state.selectedNodeId && removedNodeIds.has(state.selectedNodeId)
        ? null
        : state.selectedNodeId,
    selectedEdgeId:
      state.selectedEdgeId && removedEdgeIds.has(state.selectedEdgeId)
        ? null
        : state.selectedEdgeId,
  };
}

function removeEdgesAndCleanup(
  state: UiJourneyState,
  removedEdgeIds: Set<string>,
  appliedEdges?: JourneyEdge[],
): Partial<UiJourneyState> {
  return {
    edges: appliedEdges ?? state.edges.filter((e) => !removedEdgeIds.has(e.id)),
    nodes: state.nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        hotspots: n.data.hotspots.filter((h) => !removedEdgeIds.has(h.edgeId)),
      },
    })),
    selectedEdgeId:
      state.selectedEdgeId && removedEdgeIds.has(state.selectedEdgeId)
        ? null
        : state.selectedEdgeId,
  };
}

export const useUiJourneyStore = create<UiJourneyState>((set, get) => ({
  journeyId: null,
  journeyName: "",
  journeyCreatedAt: null,
  nodes: [],
  edges: [],
  currentScreenId: null,
  navigationStack: [],
  selectedNodeId: null,
  selectedEdgeId: null,
  stepCounter: 0,
  settleDelayMs: 800,
  mergeRevisitedScreens: true,
  drawBackEdges: true,

  onNodesChange: (changes) =>
    set((state) => {
      const nextNodes = changes.applyTo(state.nodes);
      const removed = changes.getByType("remove");
      if (removed.length > 0) {
        return removeNodesAndCleanup(
          state,
          new Set(removed.map((r) => r.id)),
          nextNodes,
        );
      }
      return { nodes: nextNodes };
    }),

  onEdgesChange: (changes) =>
    set((state) => {
      const nextEdges = changes.applyTo(state.edges);
      const removed = changes.getByType("remove");
      if (removed.length > 0) {
        return removeEdgesAndCleanup(
          state,
          new Set(removed.map((r) => r.id)),
          nextEdges,
        );
      }
      return { edges: nextEdges };
    }),

  connectNodes: (connection) =>
    set((state) => {
      if (!connection.source || !connection.target) return state;
      const nextStep = state.stepCounter + 1;
      const edge = createManualJourneyEdge(
        connection.source,
        connection.target,
        nextStep,
        connection.sourceHandle,
        connection.targetHandle,
      );
      return {
        edges: [...state.edges, edge],
        stepCounter: nextStep,
        selectedEdgeId: edge.id,
        selectedNodeId: null,
      };
    }),

  startJourney: (snapshot, topActivity) => {
    const node = createInitialScreenNode(snapshot, topActivity);
    const now = new Date();
    const stamp = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const journeyId = `jny-${Date.now().toString(36)}`;
    const appShort = topActivity?.packageName?.split(".").pop();
    const defaultName = appShort
      ? `${appShort} · ${node.data.title} (${stamp})`
      : `${node.data.title} Journey (${stamp})`;
    set({
      journeyId,
      journeyName: defaultName,
      journeyCreatedAt: now.toISOString(),
      nodes: [node],
      edges: [],
      currentScreenId: node.id,
      navigationStack: [node.id],
      selectedNodeId: node.id,
      selectedEdgeId: null,
      stepCounter: 0,
    });
    return node.id;
  },

  recordTransition: (input) => {
    const state = get();
    if (!state.currentScreenId) {
      const id = state.startJourney(input.nextSnapshot, input.nextTopActivity);
      return { targetNodeId: id, reusedExisting: false, edgeId: null };
    }

    const { nextNodes, nextEdges, nextCurrentId, nextStack, nextStep, result } =
      applyTransitionToGraph(state, input);

    set({
      nodes: nextNodes,
      edges: nextEdges,
      currentScreenId: nextCurrentId,
      navigationStack: nextStack,
      selectedNodeId: result.edgeId ? null : nextCurrentId,
      selectedEdgeId: result.edgeId,
      stepCounter: nextStep,
    });
    return result;
  },

  recaptureNodeSnapshot: (nodeId, snapshot, topActivity) =>
    set((state) => ({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const cleanSnapshot = stripRawXml(snapshot);
        const activity = topActivity?.activity ?? n.data.activity;
        return {
          ...n,
          data: {
            ...n.data,
            activity,
            packageName: topActivity?.packageName ?? n.data.packageName,
            snapshot: cleanSnapshot,
            fingerprint: computeScreenFingerprint(cleanSnapshot, activity),
            capturedAt: cleanSnapshot.capturedAt,
          },
        };
      }),
    })),

  updateNodeData: (nodeId, patch) =>
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n,
      ),
    })),

  updateEdgeData: (edgeId, patch) =>
    set((state) => ({
      edges: state.edges.map((e) =>
        e.id === edgeId
          ? { ...e, data: { ...(e.data as JourneyEdgeData), ...patch } }
          : e,
      ),
      nodes:
        patch.label !== undefined
          ? state.nodes.map((n) => ({
              ...n,
              data: {
                ...n.data,
                hotspots: n.data.hotspots.map((h) =>
                  h.edgeId === edgeId ? { ...h, label: patch.label! } : h,
                ),
              },
            }))
          : state.nodes,
    })),

  setCurrentScreen: (nodeId) =>
    set((state) => {
      if (!state.nodes.some((n) => n.id === nodeId)) return state;
      const existingIdx = state.navigationStack.lastIndexOf(nodeId);
      const nextStack =
        existingIdx >= 0
          ? state.navigationStack.slice(0, existingIdx + 1)
          : [...state.navigationStack, nodeId];
      return {
        nodes: markCurrentScreen(state.nodes, nodeId),
        currentScreenId: nodeId,
        navigationStack: nextStack,
      };
    }),

  selectNode: (nodeId) =>
    set({ selectedNodeId: nodeId, selectedEdgeId: null }),

  selectEdge: (edgeId) =>
    set({ selectedEdgeId: edgeId, selectedNodeId: null }),

  deleteNode: (nodeId) =>
    set((state) => removeNodesAndCleanup(state, new Set([nodeId]))),

  deleteEdge: (edgeId) =>
    set((state) => removeEdgesAndCleanup(state, new Set([edgeId]))),

  setSettleDelayMs: (settleDelayMs) => set({ settleDelayMs }),
  setMergeRevisitedScreens: (mergeRevisitedScreens) =>
    set({ mergeRevisitedScreens }),
  setDrawBackEdges: (drawBackEdges) => set({ drawBackEdges }),
  setJourneyName: (journeyName) => set({ journeyName }),

  loadSavedJourney: (id, name, createdAt, payload) => {
    const clean = sanitizeImportedJourney(payload);
    set({
      journeyId: id,
      journeyName: name,
      journeyCreatedAt: createdAt,
      nodes: markCurrentScreen(clean.nodes, clean.currentScreenId),
      edges: clean.edges,
      currentScreenId: clean.currentScreenId,
      navigationStack: clean.navigationStack,
      stepCounter: clean.stepCounter,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
  },

  autoLayout: () =>
    set((state) => ({
      nodes: autoLayoutJourneyGraph(state.nodes, state.edges),
    })),

  importJourney: (payload) => {
    const clean = sanitizeImportedJourney(payload);
    const now = new Date();
    const stamp = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    set({
      journeyId: `jny-${Date.now().toString(36)}`,
      journeyName: `Imported Journey (${stamp})`,
      journeyCreatedAt: now.toISOString(),
      nodes: markCurrentScreen(clean.nodes, clean.currentScreenId),
      edges: clean.edges,
      currentScreenId: clean.currentScreenId,
      navigationStack: clean.navigationStack,
      stepCounter: clean.stepCounter,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
  },

  resetJourney: () => {
    setLastActiveJourneyId(null);
    set({
      journeyId: null,
      journeyName: "",
      journeyCreatedAt: null,
      nodes: [],
      edges: [],
      currentScreenId: null,
      navigationStack: [],
      selectedNodeId: null,
      selectedEdgeId: null,
      stepCounter: 0,
    });
  },
}));
