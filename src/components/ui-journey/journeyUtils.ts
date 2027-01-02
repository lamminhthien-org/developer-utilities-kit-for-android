import type { TopActivityInfo, UiNode, UiSnapshot } from "../../lib/types";
import {
  buildXPath,
  flattenTree,
  shortClassName,
  shortResourceId,
} from "../ui-inspector/treeUtils";
import type {
  JourneyActionType,
  JourneyEdge,
  JourneyElementMeta,
  JourneyNode,
} from "./types";

const NODE_COL_GAP = 320;
const NODE_ROW_GAP = 390;

export function stripRawXml(snapshot: UiSnapshot): UiSnapshot {
  if (!snapshot.rawXml) return snapshot;
  return { ...snapshot, rawXml: "" };
}

export function resolveSemanticNode(
  node: UiNode | null,
  nodeById: Map<string, UiNode>,
  parentMap: Map<string, string | null>,
): UiNode | null {
  if (!node) return null;
  if (node.clickable && (node.contentDesc.trim() || node.resourceId.trim() || node.text.trim())) {
    return node;
  }
  let cur: UiNode | null = node;
  let fallbackWithLabel: UiNode | null =
    node.text.trim() || node.contentDesc.trim() || node.resourceId.trim()
      ? node
      : null;

  for (let depth = 0; depth < 4 && cur; depth++) {
    const parentId = parentMap.get(cur.id);
    const parent = parentId ? (nodeById.get(parentId) ?? null) : null;
    if (!parent) break;
    const hasIdent = Boolean(
      parent.contentDesc.trim() || parent.resourceId.trim() || parent.text.trim(),
    );
    if (parent.clickable && hasIdent) {
      return parent;
    }
    if (!fallbackWithLabel && hasIdent) {
      fallbackWithLabel = parent;
    }
    cur = parent;
  }
  return fallbackWithLabel ?? node;
}

export function extractElementMeta(
  node: UiNode | null,
  nodeById?: Map<string, UiNode>,
  parentMap?: Map<string, string | null>,
): JourneyElementMeta | null {
  if (!node) return null;
  const xpath =
    nodeById && parentMap ? buildXPath(node, nodeById, parentMap) : "";
  return {
    text: node.text.trim(),
    resourceId: node.resourceId.trim(),
    contentDesc: node.contentDesc.trim(),
    className: node.className.trim(),
    packageName: node.packageName.trim(),
    boundsRaw: node.boundsRaw.trim(),
    xpath,
    bounds: node.bounds,
  };
}

export function deriveTapLabel(
  meta: JourneyElementMeta | null,
  x: number,
  y: number,
): string {
  if (meta) {
    if (meta.text) {
      return meta.text.length > 26 ? `${meta.text.slice(0, 25)}…` : meta.text;
    }
    if (meta.contentDesc) {
      return meta.contentDesc.length > 26
        ? `${meta.contentDesc.slice(0, 25)}…`
        : meta.contentDesc;
    }
    if (meta.resourceId) {
      return `#${shortResourceId(meta.resourceId)}`;
    }
    if (meta.className) {
      return shortClassName(meta.className);
    }
  }
  return `Tap (${x}, ${y})`;
}

export function deriveScreenTitle(
  topActivity: TopActivityInfo | null,
  existingNodes: JourneyNode[],
): string {
  const usedTitles = new Set(existingNodes.map((n) => n.data.title));
  if (topActivity?.activity) {
    const raw = topActivity.activity.trim();
    const parts = raw.split(/[./$]/).filter(Boolean);
    const shortName = parts[parts.length - 1];
    if (shortName) {
      const base = shortName.replace(/Activity$/i, "") || shortName;
      if (!usedTitles.has(base)) return base;
      let suffix = 2;
      while (usedTitles.has(`${base} (${suffix})`)) suffix++;
      return `${base} (${suffix})`;
    }
  }
  let idx = existingNodes.length + 1;
  while (usedTitles.has(`Screen ${idx}`)) idx++;
  return `Screen ${idx}`;
}

export function extractFingerprintTokens(
  snapshot: UiSnapshot,
  activity: string | null,
): string[] {
  const tokens = new Set<string>();
  if (activity) {
    tokens.add(`act:${activity}`);
  }
  const { list } = flattenTree(snapshot.root);
  for (const { node } of list) {
    if (node.resourceId) {
      tokens.add(`id:${shortResourceId(node.resourceId)}`);
    }
    if (node.text.trim() && node.text.trim().length <= 40) {
      tokens.add(`txt:${node.text.trim().toLowerCase()}`);
    }
    if (node.contentDesc.trim() && node.contentDesc.trim().length <= 40) {
      tokens.add(`desc:${node.contentDesc.trim().toLowerCase()}`);
    }
    if (tokens.size >= 80) break;
  }
  return Array.from(tokens).sort();
}

export function computeScreenFingerprint(
  snapshot: UiSnapshot,
  activity: string | null,
): string {
  return extractFingerprintTokens(snapshot, activity).join("|");
}

function countUiTokens(fingerprint: string): number {
  if (!fingerprint) return 0;
  return fingerprint
    .split("|")
    .filter((t) => t.length > 0 && !t.startsWith("act:")).length;
}

function jaccardSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const setA = new Set(a.split("|").filter(Boolean));
  const setB = new Set(b.split("|").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function findMatchingScreenNode(
  nodes: JourneyNode[],
  fingerprint: string,
  activity: string | null,
  nextScreenDataUrl: string,
  options: {
    preferredIds?: string[];
    sourceId?: string | null;
    actionType?: JourneyActionType;
    threshold?: number;
  } = {},
): JourneyNode | null {
  const {
    preferredIds = [],
    sourceId = null,
    actionType = "tap",
    threshold = 0.74,
  } = options;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const nextUiCount = countUiTokens(fingerprint);

  const matchesCandidate = (
    candidate: JourneyNode,
    minThreshold: number,
  ): number => {
    const candUiCount = countUiTokens(candidate.data.fingerprint);
    // Avoid false merges on opaque/blank/WebView screens with < 2 UI tokens
    if (nextUiCount < 2 || candUiCount < 2) {
      return candidate.data.snapshot.screenDataUrl === nextScreenDataUrl
        ? 1
        : 0;
    }
    const score = jaccardSimilarity(candidate.data.fingerprint, fingerprint);
    return score >= minThreshold ? score : 0;
  };

  // First check preferred candidates (e.g. previous screens on navigation stack)
  const seenPreferred = new Set<string>();
  for (const id of preferredIds) {
    if (seenPreferred.has(id)) continue;
    seenPreferred.add(id);
    const candidate = byId.get(id);
    if (!candidate) continue;
    const sameActivity =
      Boolean(activity) && candidate.data.activity === activity;
    const minScore = sameActivity ? 0.62 : threshold;
    if (matchesCandidate(candidate, minScore) > 0) {
      return candidate;
    }
  }

  let best: JourneyNode | null = null;
  let bestScore = 0;
  for (const node of nodes) {
    const minScore =
      actionType === "back" && node.id === sourceId ? 0.92 : threshold;
    const score = matchesCandidate(node, minScore);
    if (score > bestScore) {
      bestScore = score;
      best = node;
    }
  }
  return best;
}

export function computeNextNodePosition(
  nodes: JourneyNode[],
  edges: JourneyEdge[],
  sourceNodeId: string | null,
): { x: number; y: number } {
  if (!sourceNodeId || nodes.length === 0) {
    return { x: 40, y: 60 };
  }
  const source = nodes.find((n) => n.id === sourceNodeId);
  if (!source) {
    return { x: 40 + nodes.length * NODE_COL_GAP, y: 60 };
  }

  const forwardOutgoing = edges.filter(
    (e) => e.source === sourceNodeId && e.data?.actionType !== "back",
  );
  const branchIndex = forwardOutgoing.length;

  let candidateX = source.position.x + NODE_COL_GAP;
  let candidateY = source.position.y + branchIndex * NODE_ROW_GAP;

  let guard = 0;
  while (
    guard < 25 &&
    nodes.some(
      (n) =>
        Math.abs(n.position.x - candidateX) < 180 &&
        Math.abs(n.position.y - candidateY) < 220,
    )
  ) {
    candidateY += NODE_ROW_GAP;
    guard++;
  }

  return { x: candidateX, y: candidateY };
}

export function autoLayoutJourneyGraph(
  nodes: JourneyNode[],
  edges: JourneyEdge[],
): JourneyNode[] {
  if (nodes.length === 0) return nodes;

  const nonBackIncoming = new Set(
    edges
      .filter((e) => e.data?.actionType !== "back" && e.source !== e.target)
      .map((e) => e.target),
  );
  // Keep forward edges, plus any back edge that creates a brand-new node (e.g. keyboard dismiss / dialog)
  const layoutEdges = edges.filter(
    (e) =>
      e.source !== e.target &&
      (e.data?.actionType !== "back" || !nonBackIncoming.has(e.target)),
  );
  const incomingCount = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const n of nodes) {
    incomingCount.set(n.id, 0);
    adjacency.set(n.id, []);
  }
  for (const e of layoutEdges) {
    // Avoid pulling the root node (nodes[0]) into a later column via a back edge
    if (e.data?.actionType === "back" && e.target === nodes[0].id) continue;
    adjacency.get(e.source)?.push(e.target);
    incomingCount.set(e.target, (incomingCount.get(e.target) ?? 0) + 1);
  }

  const depthMap = new Map<string, number>();
  const bfsFrom = (seeds: JourneyNode[]) => {
    const queue = seeds.map((n) => ({ id: n.id, depth: 0 }));
    while (queue.length > 0) {
      const item = queue.shift()!;
      if (depthMap.has(item.id)) continue;
      depthMap.set(item.id, item.depth);
      for (const next of adjacency.get(item.id) ?? []) {
        if (!depthMap.has(next)) {
          queue.push({ id: next, depth: item.depth + 1 });
        }
      }
    }
  };

  const roots = nodes.filter((n) => (incomingCount.get(n.id) ?? 0) === 0);
  bfsFrom(roots.length > 0 ? roots : [nodes[0]]);

  // Also lay out any disconnected cyclic components
  for (const n of nodes) {
    if (!depthMap.has(n.id)) {
      bfsFrom([n]);
    }
  }

  const columns = new Map<number, JourneyNode[]>();
  for (const n of nodes) {
    const d = depthMap.get(n.id) ?? 0;
    const list = columns.get(d) ?? [];
    list.push(n);
    columns.set(d, list);
  }

  const maxColHeight = Math.max(
    ...Array.from(columns.values()).map((c) => (c.length - 1) * NODE_ROW_GAP),
    0,
  );
  const centerY = 40 + maxColHeight / 2;

  const positioned = new Map<string, { x: number; y: number }>();
  for (const [depth, colNodes] of columns.entries()) {
    const totalHeight = (colNodes.length - 1) * NODE_ROW_GAP;
    const startY = centerY - totalHeight / 2;
    colNodes.forEach((n, idx) => {
      positioned.set(n.id, {
        x: 40 + depth * NODE_COL_GAP,
        y: startY + idx * NODE_ROW_GAP,
      });
    });
  }

  return nodes.map((n) => ({
    ...n,
    position: positioned.get(n.id) ?? n.position,
  }));
}

export function collapseStackDuplicates(stack: string[]): string[] {
  const out: string[] = [];
  for (const id of stack) {
    if (out[out.length - 1] !== id) out.push(id);
  }
  return out;
}
