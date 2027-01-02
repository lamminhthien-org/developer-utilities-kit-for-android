import { MarkerType } from "@xyflow/react";
import type { TopActivityInfo, UiSnapshot } from "../../lib/types";
import {
  computeNextNodePosition,
  computeScreenFingerprint,
  deriveScreenTitle,
  findMatchingScreenNode,
  stripRawXml,
} from "./journeyUtils";
import type {
  JourneyActionType,
  JourneyEdge,
  JourneyElementMeta,
  JourneyNode,
  JourneyScrollData,
} from "./types";

export interface RecordTransitionInput {
  sourceScreenId?: string | null;
  actionType: JourneyActionType;
  label: string;
  note?: string;
  x?: number;
  y?: number;
  normX?: number;
  normY?: number;
  elementMeta?: JourneyElementMeta | null;
  scroll?: JourneyScrollData | null;
  nextSnapshot: UiSnapshot;
  nextTopActivity: TopActivityInfo | null;
}

export interface RecordTransitionResult {
  targetNodeId: string;
  reusedExisting: boolean;
  edgeId: string | null;
}

export interface JourneyGraphSnapshot {
  nodes: JourneyNode[];
  edges: JourneyEdge[];
  currentScreenId: string | null;
  navigationStack: string[];
  stepCounter: number;
  mergeRevisitedScreens: boolean;
  drawBackEdges: boolean;
}

export function getActionColor(actionType: JourneyActionType): string {
  switch (actionType) {
    case "back":
      return "#f59e0b";
    case "home":
      return "#8b5cf6";
    case "scroll":
      return "#06b6d4";
    case "manual":
      return "#0ea5e9";
    default:
      return "#10b981";
  }
}

export function buildEdgeMarker(color: string) {
  return {
    type: MarkerType.ArrowClosed,
    width: 16,
    height: 16,
    color,
  };
}

export function markCurrentScreen(
  nodes: JourneyNode[],
  currentId: string | null,
): JourneyNode[] {
  return nodes.map((n) => ({
    ...n,
    data: {
      ...n.data,
      isCurrent: n.id === currentId,
    },
  }));
}

export function createInitialScreenNode(
  snapshot: UiSnapshot,
  topActivity: TopActivityInfo | null,
): JourneyNode {
  const cleanSnapshot = stripRawXml(snapshot);
  const activity = topActivity?.activity ?? null;
  return {
    id: "scr-1",
    type: "screenNode",
    position: { x: 40, y: 80 },
    data: {
      title: deriveScreenTitle(topActivity, []),
      activity,
      packageName: topActivity?.packageName ?? null,
      snapshot: cleanSnapshot,
      fingerprint: computeScreenFingerprint(cleanSnapshot, activity),
      note: "",
      capturedAt: cleanSnapshot.capturedAt,
      isCurrent: true,
      hotspots: [],
    },
  };
}

export function createManualJourneyEdge(
  sourceId: string,
  targetId: string,
  stepNumber: number,
  sourceHandle?: string | null,
  targetHandle?: string | null,
): JourneyEdge {
  const isSelfLoop = sourceId === targetId;
  return {
    id: `edge-${stepNumber}-${Date.now().toString(36)}`,
    source: sourceId,
    target: targetId,
    sourceHandle: sourceHandle ?? (isSelfLoop ? "bottom-source" : "right-source"),
    targetHandle: targetHandle ?? (isSelfLoop ? "bottom-target" : "left-target"),
    type: "journeyEdge",
    markerEnd: buildEdgeMarker(getActionColor("manual")),
    data: {
      stepNumber,
      actionType: "manual",
      label: "Manual link",
      note: "",
      createdAt: new Date().toISOString(),
    },
  };
}

export function applyTransitionToGraph(
  state: JourneyGraphSnapshot,
  input: RecordTransitionInput,
): {
  nextNodes: JourneyNode[];
  nextEdges: JourneyEdge[];
  nextCurrentId: string;
  nextStack: string[];
  nextStep: number;
  result: RecordTransitionResult;
} {
  const sourceId =
    (input.sourceScreenId &&
    state.nodes.some((n) => n.id === input.sourceScreenId)
      ? input.sourceScreenId
      : state.currentScreenId)!;

  const cleanSnapshot = stripRawXml(input.nextSnapshot);
  const nextActivity = input.nextTopActivity?.activity ?? null;
  const nextFingerprint = computeScreenFingerprint(cleanSnapshot, nextActivity);

  const preferredIds =
    input.actionType === "back"
      ? state.navigationStack.slice(0, -1).reverse()
      : [];

  const matchedNode = state.mergeRevisitedScreens
    ? findMatchingScreenNode(
        state.nodes,
        nextFingerprint,
        nextActivity,
        cleanSnapshot.screenDataUrl,
        {
          preferredIds,
          sourceId,
          actionType: input.actionType,
        },
      )
    : null;

  let targetNodeId: string;
  let nextNodes = [...state.nodes];
  let reusedExisting = false;

  if (matchedNode) {
    reusedExisting = true;
    targetNodeId = matchedNode.id;
    nextNodes = nextNodes.map((n) =>
      n.id === matchedNode.id
        ? {
            ...n,
            data: {
              ...n.data,
              snapshot: cleanSnapshot,
              fingerprint: nextFingerprint,
              capturedAt: cleanSnapshot.capturedAt,
            },
          }
        : n,
    );
  } else {
    targetNodeId = `scr-${Date.now().toString(36)}-${state.nodes.length + 1}`;
    const position = computeNextNodePosition(
      state.nodes,
      state.edges,
      sourceId,
    );
    const newNode: JourneyNode = {
      id: targetNodeId,
      type: "screenNode",
      position,
      data: {
        title: deriveScreenTitle(input.nextTopActivity, state.nodes),
        activity: nextActivity,
        packageName: input.nextTopActivity?.packageName ?? null,
        snapshot: cleanSnapshot,
        fingerprint: nextFingerprint,
        note: "",
        capturedAt: cleanSnapshot.capturedAt,
        isCurrent: true,
        hotspots: [],
      },
    };
    nextNodes.push(newNode);
  }

  const shouldCreateEdge =
    input.actionType !== "back" || state.drawBackEdges || !reusedExisting;
  const nextStep = shouldCreateEdge
    ? state.stepCounter + 1
    : state.stepCounter;

  let edgeId: string | null = null;
  const nextEdges = [...state.edges];

  if (shouldCreateEdge) {
    edgeId = `edge-${nextStep}-${Date.now().toString(36)}`;
    const sourceNode = nextNodes.find((n) => n.id === sourceId);
    const targetNode = nextNodes.find((n) => n.id === targetNodeId);
    const isSelfLoop = sourceId === targetNodeId;
    const isLeftwardReturn =
      Boolean(sourceNode && targetNode) &&
      targetNode!.position.x < sourceNode!.position.x;
    const useBottomHandles =
      isSelfLoop || input.actionType === "back" || isLeftwardReturn;

    const newEdge: JourneyEdge = {
      id: edgeId,
      source: sourceId,
      target: targetNodeId,
      sourceHandle: useBottomHandles ? "bottom-source" : "right-source",
      targetHandle: useBottomHandles ? "bottom-target" : "left-target",
      type: "journeyEdge",
      markerEnd: buildEdgeMarker(getActionColor(input.actionType)),
      data: {
        stepNumber: nextStep,
        actionType: input.actionType,
        label: input.label,
        note: input.note?.trim() ?? "",
        x: input.x,
        y: input.y,
        normX: input.normX,
        normY: input.normY,
        elementMeta: input.elementMeta ?? null,
        scroll: input.scroll ?? null,
        createdAt: new Date().toISOString(),
      },
    };
    nextEdges.push(newEdge);

    if (
      (input.actionType === "tap" &&
        input.x !== undefined &&
        input.y !== undefined) ||
      (input.actionType === "scroll" && input.scroll)
    ) {
      const spotX = input.scroll ? input.scroll.x1 : input.x!;
      const spotY = input.scroll ? input.scroll.y1 : input.y!;
      nextNodes = nextNodes.map((n) =>
        n.id === sourceId
          ? {
              ...n,
              data: {
                ...n.data,
                hotspots: [
                  ...n.data.hotspots,
                  {
                    edgeId: edgeId!,
                    stepNumber: nextStep,
                    x: spotX,
                    y: spotY,
                    normX: input.normX ?? 0,
                    normY: input.normY ?? 0,
                    label: input.label,
                    targetScreenId: targetNodeId,
                    bounds: input.elementMeta?.bounds ?? null,
                    scroll: input.scroll ?? null,
                  },
                ],
              },
            }
          : n,
      );
    }
  }

  let nextStack = [...state.navigationStack];
  if (input.actionType === "back") {
    const existingIdx = nextStack.lastIndexOf(targetNodeId);
    if (existingIdx >= 0) {
      nextStack = nextStack.slice(0, existingIdx + 1);
    } else {
      // Back went to an unexpected new screen (e.g. exit dialog): pop current first
      const popped = nextStack.length > 1 ? nextStack.slice(0, -1) : nextStack;
      nextStack = [...popped, targetNodeId];
    }
  } else if (nextStack[nextStack.length - 1] !== targetNodeId) {
    nextStack.push(targetNodeId);
  }

  return {
    nextNodes: markCurrentScreen(nextNodes, targetNodeId),
    nextEdges,
    nextCurrentId: targetNodeId,
    nextStack,
    nextStep,
    result: { targetNodeId, reusedExisting, edgeId },
  };
}
