import type {
  JourneyActionType,
  JourneyEdge,
  JourneyHotspot,
  JourneyNode,
  JourneyScrollData,
} from "./types";

export type JourneyViewMode = "flowchart" | "guideline" | "slides";

export interface GuideStep {
  id: string;
  index: number; // 1-based display index
  stepNumber: number;
  kind: "action" | "result";
  actionType: JourneyActionType | "finish";
  instruction: string;
  actionBadge: string;
  note: string;
  sourceNode: JourneyNode;
  targetNode: JourneyNode | null;
  edge: JourneyEdge | null;
  hotspot: JourneyHotspot | null;
  scroll: JourneyScrollData | null;
}

export interface GuideDocument {
  title: string;
  packageName: string | null;
  screenCount: number;
  actionCount: number;
  steps: GuideStep[];
}

function cleanLabel(raw: string): string {
  return raw.replace(/^Tap\s+/i, "").replace(/^Scroll\s+/i, "").trim();
}

export function formatActionBadge(
  actionType: JourneyActionType | "finish",
  scroll?: JourneyScrollData | null,
): string {
  switch (actionType) {
    case "tap":
      return "Tap";
    case "scroll":
      return scroll?.direction ? `Swipe ${scroll.direction}` : "Swipe";
    case "back":
      return "Back";
    case "home":
      return "Home";
    case "manual":
      return "Next";
    case "finish":
      return "Result";
  }
}

export function formatStepInstruction(
  edge: JourneyEdge,
  sourceNode: JourneyNode,
  targetNode: JourneyNode | null,
): string {
  const d = edge.data;
  if (!d) return `Continue from ${sourceNode.data.title}`;

  const rawLabel = d.label?.trim() || "";
  const cleaned = cleanLabel(rawLabel);

  switch (d.actionType) {
    case "tap":
      if (cleaned && !/^Tap\s*\(/i.test(rawLabel)) {
        return `Tap "${cleaned}"`;
      }
      return `Tap highlighted area on ${sourceNode.data.title}`;
    case "scroll": {
      const dir = d.scroll?.direction ?? "down";
      if (cleaned && !/^Scroll\s+(up|down|left|right|custom)$/i.test(rawLabel)) {
        return `Swipe ${dir} on ${cleaned}`;
      }
      return `Swipe ${dir} on ${sourceNode.data.title}`;
    }
    case "back":
      return targetNode
        ? `Press Back to return to ${targetNode.data.title}`
        : "Press Back";
    case "home":
      return "Press Home to exit to launcher";
    case "manual":
      if (rawLabel && rawLabel !== "Manual link") return rawLabel;
      return targetNode
        ? `Go to ${targetNode.data.title}`
        : `Continue from ${sourceNode.data.title}`;
  }
}

function buildHotspotFromEdge(edge: JourneyEdge): JourneyHotspot | null {
  const d = edge.data;
  if (!d) return null;
  if (d.actionType === "scroll" && d.scroll) {
    return {
      edgeId: edge.id,
      stepNumber: d.stepNumber,
      x: d.scroll.x1,
      y: d.scroll.y1,
      normX: d.normX ?? 0,
      normY: d.normY ?? 0,
      label: d.label,
      targetScreenId: edge.target,
      bounds: d.elementMeta?.bounds ?? null,
      scroll: d.scroll,
    };
  }
  if (d.x !== undefined && d.y !== undefined) {
    return {
      edgeId: edge.id,
      stepNumber: d.stepNumber,
      x: d.x,
      y: d.y,
      normX: d.normX ?? 0,
      normY: d.normY ?? 0,
      label: d.label,
      targetScreenId: edge.target,
      bounds: d.elementMeta?.bounds ?? null,
      scroll: null,
    };
  }
  return null;
}

export function buildJourneyGuide(
  journeyName: string,
  nodes: JourneyNode[],
  edges: JourneyEdge[],
): GuideDocument {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const sortedEdges = [...edges].sort(
    (a, b) => (a.data?.stepNumber ?? 0) - (b.data?.stepNumber ?? 0),
  );

  const steps: GuideStep[] = [];
  for (const edge of sortedEdges) {
    const sourceNode = nodeMap.get(edge.source);
    if (!sourceNode) continue;
    const targetNode = nodeMap.get(edge.target) ?? null;
    const d = edge.data;
    const actionType = d?.actionType ?? "tap";
    const note = d?.note?.trim() || sourceNode.data.note?.trim() || "";

    steps.push({
      id: edge.id,
      index: steps.length + 1,
      stepNumber: d?.stepNumber ?? steps.length + 1,
      kind: "action",
      actionType,
      instruction: formatStepInstruction(edge, sourceNode, targetNode),
      actionBadge: formatActionBadge(actionType, d?.scroll),
      note,
      sourceNode,
      targetNode,
      edge,
      hotspot: buildHotspotFromEdge(edge),
      scroll: d?.scroll ?? null,
    });
  }

  // Append final arrival screen if the last action lands on a distinct screen
  const lastStep = steps[steps.length - 1];
  if (lastStep?.targetNode && lastStep.targetNode.id !== lastStep.sourceNode.id) {
    const endNode = lastStep.targetNode;
    const customLabel = endNode.data.resultLabel?.trim();
    steps.push({
      id: `result-${endNode.id}`,
      index: steps.length + 1,
      stepNumber: steps.length + 1,
      kind: "result",
      actionType: "finish",
      instruction: customLabel || `Done — ${endNode.data.title}`,
      actionBadge: "Result",
      note:
        endNode.data.note?.trim() ||
        `You have reached ${endNode.data.title}.`,
      sourceNode: endNode,
      targetNode: null,
      edge: null,
      hotspot: null,
      scroll: null,
    });
  } else if (steps.length === 0 && nodes.length > 0) {
    const first = nodes[0];
    const customLabel = first.data.resultLabel?.trim();
    steps.push({
      id: `screen-${first.id}`,
      index: 1,
      stepNumber: 1,
      kind: "result",
      actionType: "finish",
      instruction: customLabel || `Start on ${first.data.title}`,
      actionBadge: "Screen",
      note: first.data.note?.trim() || "Capture taps or swipes to add steps.",
      sourceNode: first,
      targetNode: null,
      edge: null,
      hotspot: null,
      scroll: null,
    });
  }

  const packageName =
    nodes.find((n) => n.data.packageName)?.data.packageName ??
    nodes[0]?.data.snapshot?.root?.packageName ??
    null;

  return {
    title: journeyName.trim() || "App Usage Guideline",
    packageName,
    screenCount: nodes.length,
    actionCount: sortedEdges.length,
    steps,
  };
}
