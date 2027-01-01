import type { OcrTextBox, UiNode } from "../../lib/types";

export interface FlatNode {
  node: UiNode;
  depth: number;
  parentId: string | null;
}

export function shortClassName(className: string): string {
  const parts = className.split(".");
  return parts[parts.length - 1] || className || "View";
}

export function shortResourceId(resourceId: string): string {
  const idx = resourceId.indexOf(":id/");
  return idx >= 0 ? resourceId.slice(idx + 4) : resourceId;
}

export function flattenTree(root: UiNode | null): {
  list: FlatNode[];
  byId: Map<string, UiNode>;
  parentMap: Map<string, string | null>;
} {
  const list: FlatNode[] = [];
  const byId = new Map<string, UiNode>();
  const parentMap = new Map<string, string | null>();

  if (!root) return { list, byId, parentMap };

  const walk = (node: UiNode, depth: number, parentId: string | null) => {
    list.push({ node, depth, parentId });
    byId.set(node.id, node);
    parentMap.set(node.id, parentId);
    for (const child of node.children) {
      walk(child, depth + 1, node.id);
    }
  };

  walk(root, 0, null);
  return { list, byId, parentMap };
}

export function getAncestorIds(
  nodeId: string,
  parentMap: Map<string, string | null>,
): string[] {
  const ancestors: string[] = [];
  let cur = parentMap.get(nodeId) ?? null;
  while (cur) {
    ancestors.push(cur);
    cur = parentMap.get(cur) ?? null;
  }
  return ancestors;
}

export function buildXPath(
  node: UiNode,
  byId: Map<string, UiNode>,
  parentMap: Map<string, string | null>,
): string {
  if (node.resourceId) {
    return `//*[@resource-id="${node.resourceId.replace(/"/g, '\\"')}"]`;
  }
  if (node.contentDesc) {
    return `//*[@content-desc="${node.contentDesc.replace(/"/g, '\\"')}"]`;
  }
  if (node.text) {
    return `//${node.className || "*"}[@text="${node.text.replace(/"/g, '\\"')}"]`;
  }

  // Positional XPath fallback
  const segments: string[] = [];
  let current: UiNode | undefined = node;
  while (current && current.className !== "hierarchy") {
    const parentId: string | null = parentMap.get(current.id) ?? null;
    const parent: UiNode | undefined = parentId ? byId.get(parentId) : undefined;
    const cls = current.className || "*";
    if (parent) {
      const sameClass = parent.children.filter(
        (c: UiNode) => (c.className || "*") === cls,
      );
      if (sameClass.length > 1) {
        const pos = sameClass.findIndex((c: UiNode) => c.id === current!.id) + 1;
        segments.unshift(`${cls}[${pos}]`);
      } else {
        segments.unshift(cls);
      }
    } else {
      segments.unshift(cls);
    }
    current = parent;
  }
  return `//${segments.join("/") || "*"}`;
}

export function matchesSearch(node: UiNode, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return (
    node.text.toLowerCase().includes(q) ||
    node.resourceId.toLowerCase().includes(q) ||
    node.className.toLowerCase().includes(q) ||
    node.contentDesc.toLowerCase().includes(q) ||
    node.packageName.toLowerCase().includes(q)
  );
}

export function nodeArea(node: UiNode): number {
  if (!node.bounds) return Number.POSITIVE_INFINITY;
  return node.bounds.width * node.bounds.height;
}

export function findSmallestNodeAtPoint(
  nodes: FlatNode[],
  x: number,
  y: number,
): UiNode | null {
  let best: UiNode | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  let bestDepth = -1;

  for (const { node, depth } of nodes) {
    const b = node.bounds;
    if (!b || b.width <= 0 || b.height <= 0) continue;
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) {
      const area = b.width * b.height;
      if (area < bestArea || (area === bestArea && depth > bestDepth)) {
        best = node;
        bestArea = area;
        bestDepth = depth;
      }
    }
  }

  return best;
}

export function findSmallestOcrBoxAtPoint(
  boxes: OcrTextBox[],
  x: number,
  y: number,
): OcrTextBox | null {
  let best: OcrTextBox | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const box of boxes) {
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
      const area = box.width * box.height;
      if (area < bestArea) {
        best = box;
        bestArea = area;
      }
    }
  }
  return best;
}
