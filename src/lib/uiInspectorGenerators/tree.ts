import type { UiBounds, UiNode, UiSnapshot } from "../types";
import type { ActionableElement, FlatUiNode, GeneratorOptions } from "./types";
import {
  escapeDoubleQuote,
  escapeXPathValue,
  shortClassName,
  shortResourceId,
  toCamelCase,
  toSnakeCase,
} from "./utils";

export function flattenUiTree(root: UiNode | null): {
  list: FlatUiNode[];
  byId: Map<string, UiNode>;
  parentMap: Map<string, string | null>;
} {
  const list: FlatUiNode[] = [];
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

export function buildXPath(
  node: UiNode,
  byId: Map<string, UiNode>,
  parentMap: Map<string, string | null>,
): string {
  if (node.resourceId) {
    return `//*[@resource-id="${escapeXPathValue(node.resourceId)}"]`;
  }
  if (node.contentDesc) {
    return `//*[@content-desc="${escapeXPathValue(node.contentDesc)}"]`;
  }
  if (node.text) {
    return `//${node.className || "*"}[@text="${escapeXPathValue(node.text)}"]`;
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

export function buildUiSelector(node: UiNode): string {
  const parts: string[] = [];
  if (node.resourceId) {
    parts.push(`resourceId("${escapeDoubleQuote(node.resourceId)}")`);
  } else if (node.contentDesc) {
    parts.push(`description("${escapeDoubleQuote(node.contentDesc)}")`);
  } else if (node.text) {
    parts.push(`text("${escapeDoubleQuote(node.text)}")`);
  }
  if (parts.length === 0 && node.className) {
    parts.push(`className("${escapeDoubleQuote(node.className)}")`);
    parts.push(`instance(${node.index})`);
  }
  return `new UiSelector().${parts.join(".")}`;
}

function getChildTextHint(node: UiNode): string {
  for (const child of node.children) {
    if (child.text?.trim()) return child.text.trim();
    if (child.contentDesc?.trim()) return child.contentDesc.trim();
    const nested = getChildTextHint(child);
    if (nested) return nested;
  }
  return "";
}

function inferLabel(node: UiNode): string {
  if (node.text?.trim()) return node.text.trim();
  if (node.contentDesc?.trim()) return node.contentDesc.trim();
  const childHint = getChildTextHint(node);
  if (childHint) return childHint;
  if (node.resourceId?.trim()) {
    return shortResourceId(node.resourceId)
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  return `${shortClassName(node.className)} ${node.id}`;
}

function inferControlType(node: UiNode): ActionableElement["controlType"] {
  const cls = node.className.toLowerCase();
  if (cls.includes("edittext") || cls.includes("textfield")) return "input";
  if (cls.includes("switch") || cls.includes("toggle")) return "switch";
  if (cls.includes("checkbox") || cls.includes("radiobutton") || node.checkable)
    return "checkbox";
  if (cls.includes("recyclerview") || cls.includes("listview") || node.scrollable)
    return "list";
  if (cls.includes("button") || cls.includes("imagebutton") || node.clickable)
    return "button";
  return "view";
}

function getActiveFlags(node: UiNode): string[] {
  const flags: string[] = [];
  if (node.clickable) flags.push("clickable");
  if (node.enabled) flags.push("enabled");
  if (node.focusable) flags.push("focusable");
  if (node.focused) flags.push("focused");
  if (node.scrollable) flags.push("scrollable");
  if (node.selected) flags.push("selected");
  if (node.checkable) flags.push("checkable");
  if (node.checked) flags.push("checked");
  if (node.password) flags.push("password");
  return flags;
}

export function detectPackageName(snapshot: UiSnapshot): string {
  const { list } = flattenUiTree(snapshot.root);
  const counts = new Map<string, number>();
  for (const { node } of list) {
    const pkg = node.packageName?.trim();
    if (!pkg) continue;
    counts.set(pkg, (counts.get(pkg) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [pkg, count] of counts.entries()) {
    if (count > bestCount) {
      best = pkg;
      bestCount = count;
    }
  }
  return best || "com.example.app";
}

export function formatAdbTap(
  bounds: UiBounds | null,
  serial: string | null,
  includeSerial: boolean,
): string {
  const prefix = includeSerial && serial ? `adb -s ${serial}` : "adb";
  if (!bounds) {
    return `# No bounds available for this node`;
  }
  return `${prefix} shell input tap ${bounds.centerX} ${bounds.centerY}`;
}

export function buildActionableElements(
  snapshot: UiSnapshot,
  selectedIds: Set<string>,
  options: Pick<GeneratorOptions, "serial" | "includeSerial">,
): ActionableElement[] {
  const { list, byId, parentMap } = flattenUiTree(snapshot.root);
  const usedNames = new Map<string, number>();
  const elements: ActionableElement[] = [];

  for (const { node } of list) {
    if (!selectedIds.has(node.id)) continue;

    const label = inferLabel(node);
    const rawSnake = toSnakeCase(label, `element_${node.id}`).slice(0, 40);
    const count = usedNames.get(rawSnake) ?? 0;
    usedNames.set(rawSnake, count + 1);
    const snakeName = count === 0 ? rawSnake : `${rawSnake}_${count + 1}`;
    const camelName = toCamelCase(snakeName);

    const xpath = buildXPath(node, byId, parentMap);
    const uiSelector = buildUiSelector(node);
    const controlType = inferControlType(node);

    let preferredLocator: ActionableElement["preferredLocator"];
    if (node.contentDesc?.trim()) {
      preferredLocator = {
        strategy: "accessibilityId",
        value: node.contentDesc.trim(),
      };
    } else if (node.resourceId?.trim()) {
      preferredLocator = {
        strategy: "id",
        value: node.resourceId.trim(),
      };
    } else {
      preferredLocator = {
        strategy: "xpath",
        value: xpath,
      };
    }

    elements.push({
      step: elements.length + 1,
      node,
      label,
      snakeName,
      camelName,
      shortClass: shortClassName(node.className),
      shortId: shortResourceId(node.resourceId),
      preferredLocator,
      xpath,
      uiSelector,
      bounds: node.bounds,
      adbCommand: formatAdbTap(node.bounds, options.serial, options.includeSerial),
      controlType,
      isInput: controlType === "input",
      activeFlags: getActiveFlags(node),
    });
  }

  return elements;
}

export function filterCandidateNodes(
  snapshot: UiSnapshot,
  params: {
    clickableOnly: boolean;
    includeLabeled: boolean;
    includeZeroBounds: boolean;
    search: string;
  },
): UiNode[] {
  const { list } = flattenUiTree(snapshot.root);
  const q = params.search.trim().toLowerCase();

  return list
    .map(({ node }) => node)
    .filter((node) => {
      if (node.className === "hierarchy") return false;
      const hasBounds =
        node.bounds !== null &&
        node.bounds.width > 0 &&
        node.bounds.height > 0;
      if (!params.includeZeroBounds && !hasBounds) return false;

      const hasLabel = Boolean(node.text?.trim() || node.contentDesc?.trim());
      if (params.clickableOnly) {
        if (!node.clickable && !(params.includeLabeled && hasLabel)) {
          return false;
        }
      }

      if (q) {
        const hay = [
          node.text,
          node.contentDesc,
          node.resourceId,
          node.className,
          node.id,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
}
