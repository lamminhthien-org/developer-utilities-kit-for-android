import {
  collapseStackDuplicates,
  computeScreenFingerprint,
  stripRawXml,
} from "./journeyUtils";
import type { JourneyEdge, JourneyExportPayload, JourneyNode } from "./types";

export function sanitizeImportedJourney(payload: JourneyExportPayload): {
  nodes: JourneyNode[];
  edges: JourneyEdge[];
  currentScreenId: string | null;
  navigationStack: string[];
  stepCounter: number;
} {
  const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
  const validNodes: JourneyNode[] = rawNodes
    .filter(
      (n): n is JourneyNode =>
        Boolean(n?.id) &&
        typeof n.position?.x === "number" &&
        typeof n.position?.y === "number" &&
        Boolean(n.data?.snapshot?.screenDataUrl),
    )
    .map((n, idx) => {
      const cleanSnap = stripRawXml(n.data.snapshot);
      const activity = n.data.activity ?? null;
      return {
        ...n,
        type: "screenNode",
        data: {
          ...n.data,
          title: n.data.title || `Screen ${idx + 1}`,
          activity,
          packageName: n.data.packageName ?? null,
          snapshot: cleanSnap,
          fingerprint:
            n.data.fingerprint || computeScreenFingerprint(cleanSnap, activity),
          note: n.data.note ?? "",
          hotspots: Array.isArray(n.data.hotspots) ? n.data.hotspots : [],
        },
      };
    });

  const nodeIds = new Set(validNodes.map((n) => n.id));
  const rawEdges = Array.isArray(payload.edges) ? payload.edges : [];
  const validEdges: JourneyEdge[] = rawEdges.filter(
    (e): e is JourneyEdge =>
      Boolean(e?.id) && nodeIds.has(e.source) && nodeIds.has(e.target),
  );
  const edgeIds = new Set(validEdges.map((e) => e.id));

  const cleanedNodes = validNodes.map((n) => ({
    ...n,
    data: {
      ...n.data,
      hotspots: n.data.hotspots.filter((h) => edgeIds.has(h.edgeId)),
    },
  }));

  const resolvedCurrentId =
    payload.currentScreenId && nodeIds.has(payload.currentScreenId)
      ? payload.currentScreenId
      : (cleanedNodes[0]?.id ?? null);

  const rawStack = Array.isArray(payload.navigationStack)
    ? payload.navigationStack.filter((id) => nodeIds.has(id))
    : [];
  const collapsed = collapseStackDuplicates(rawStack);
  const navigationStack =
    collapsed.length > 0
      ? collapsed
      : resolvedCurrentId
        ? [resolvedCurrentId]
        : [];

  const maxEdgeStep = validEdges.reduce(
    (max, e) => Math.max(max, e.data?.stepNumber ?? 0),
    0,
  );
  const stepCounter = Math.max(
    typeof payload.stepCounter === "number" ? payload.stepCounter : 0,
    maxEdgeStep,
  );

  return {
    nodes: cleanedNodes,
    edges: validEdges,
    currentScreenId: resolvedCurrentId,
    navigationStack,
    stepCounter,
  };
}

export function buildJourneyMermaid(
  nodes: JourneyNode[],
  edges: JourneyEdge[],
): string {
  const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, "_");
  const esc = (s: string) => s.replace(/"/g, "'").replace(/\n/g, " ");

  const lines: string[] = ["# UI User Journey", "", "```mermaid", "flowchart LR"];

  for (const n of nodes) {
    const notePart = n.data.note ? ` — ${esc(n.data.note)}` : "";
    lines.push(`  ${safeId(n.id)}["${esc(n.data.title)}${notePart}"]`);
  }

  for (const e of edges) {
    const d = e.data;
    const coords = d?.scroll
      ? ` (${d.scroll.x1},${d.scroll.y1}->${d.scroll.x2},${d.scroll.y2})`
      : d?.x !== undefined && d?.y !== undefined
        ? ` (${d.x},${d.y})`
        : "";
    const notePart = d?.note ? ` | ${esc(d.note)}` : "";
    const label = `#${d?.stepNumber ?? "?"} ${esc(d?.label ?? "Action")}${coords}${notePart}`;
    const arrow = d?.actionType === "back" ? "-.->" : "-->";
    lines.push(`  ${safeId(e.source)} ${arrow}|"${label}"| ${safeId(e.target)}`);
  }

  lines.push("```", "", "## Steps Detail", "");
  for (const e of edges) {
    const d = e.data;
    const src = nodes.find((n) => n.id === e.source)?.data.title ?? e.source;
    const tgt = nodes.find((n) => n.id === e.target)?.data.title ?? e.target;
    const coords = d?.scroll
      ? ` swipe \`(${d.scroll.x1}, ${d.scroll.y1}) → (${d.scroll.x2}, ${d.scroll.y2})\` (${d.scroll.durationMs}ms)`
      : d?.x !== undefined && d?.y !== undefined
        ? ` at \`(${d.x}, ${d.y})\``
        : "";
    const cls = d?.elementMeta?.className
      ? ` · \`${d.elementMeta.className}\``
      : "";
    const xpath = d?.elementMeta?.xpath
      ? ` · XPath: \`${d.elementMeta.xpath}\``
      : "";
    const note = d?.note ? ` — **Note:** ${d.note}` : "";
    lines.push(
      `- **#${d?.stepNumber ?? "?"}** [${d?.actionType ?? "tap"}] **${src}** → **${tgt}**: \`${d?.label ?? ""}\`${coords}${cls}${xpath}${note}`,
    );
  }

  return lines.join("\n");
}
