import type { Edge, Node } from "@xyflow/react";
import type { UiBounds, UiSnapshot } from "../../lib/types";

export type JourneyActionType = "tap" | "scroll" | "back" | "home" | "manual";

export type ScrollDirection = "up" | "down" | "left" | "right" | "custom";

export interface JourneyScrollData {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  durationMs: number;
  direction: ScrollDirection;
}

export interface JourneyElementMeta {
  text: string;
  resourceId: string;
  contentDesc: string;
  className: string;
  packageName?: string;
  boundsRaw?: string;
  xpath: string;
  bounds: UiBounds | null;
}

export interface JourneyHotspot {
  edgeId: string;
  stepNumber: number;
  x: number;
  y: number;
  normX: number;
  normY: number;
  label: string;
  targetScreenId: string;
  bounds?: UiBounds | null;
  scroll?: JourneyScrollData | null;
}

export interface JourneyScreenNodeData extends Record<string, unknown> {
  title: string;
  activity: string | null;
  packageName: string | null;
  snapshot: UiSnapshot;
  fingerprint: string;
  note: string;
  resultLabel?: string;
  capturedAt: string;
  isCurrent: boolean;
  hotspots: JourneyHotspot[];
}

export interface JourneyEdgeData extends Record<string, unknown> {
  stepNumber: number;
  actionType: JourneyActionType;
  label: string;
  note: string;
  x?: number;
  y?: number;
  normX?: number;
  normY?: number;
  elementMeta?: JourneyElementMeta | null;
  scroll?: JourneyScrollData | null;
  createdAt: string;
}

export type JourneyNode = Node<JourneyScreenNodeData, "screenNode">;
export type JourneyEdge = Edge<JourneyEdgeData, "journeyEdge">;

export interface JourneyExportPayload {
  version: 1;
  exportedAt: string;
  currentScreenId: string | null;
  navigationStack: string[];
  stepCounter: number;
  nodes: JourneyNode[];
  edges: JourneyEdge[];
}
