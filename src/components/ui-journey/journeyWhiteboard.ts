import { buildJourneyExportFilename } from "./journeyIo";
import { getActionColor } from "./journeyTransition";
import type { JourneyEdge, JourneyNode } from "./types";

const CARD_W = 220;
const HEADER_H = 34;
const IMG_PAD = 10;
const IMG_H = 260;
const CARD_H = HEADER_H + IMG_H + IMG_PAD * 2 + 24;

function baseElement(
  id: string,
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 3 },
    seed: Math.floor(Math.random() * 1_000_000),
    version: 1,
    versionNonce: Math.floor(Math.random() * 1_000_000),
    isDeleted: false,
    boundElements: [],
    updated: Date.now(),
    link: null,
    locked: false,
    ...extra,
  };
}

function textElement(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  fontSize: number,
  strokeColor = "#18181b",
  extra: Record<string, unknown> = {},
) {
  return baseElement(id, "text", x, y, width, height, {
    text,
    originalText: text,
    fontSize,
    fontFamily: 2,
    textAlign: "left",
    verticalAlign: "top",
    lineHeight: 1.25,
    strokeColor,
    roundness: null,
    containerId: null,
    ...extra,
  });
}

export function buildExcalidrawPayload(
  nodes: JourneyNode[],
  edges: JourneyEdge[],
) {
  const elements: Record<string, unknown>[] = [];
  const files: Record<string, unknown> = {};
  const cardByNodeId = new Map<
    string,
    { id: string; x: number; y: number; w: number; h: number }
  >();

  // 1. Convert each ScreenNode into a framed whiteboard card + embedded screenshot + note
  for (const node of nodes) {
    const x = Math.round(node.position.x * 1.15);
    const y = Math.round(node.position.y * 1.15);
    const groupId = `grp-${node.id}`;
    const cardId = `card-${node.id}`;
    const fileId = `file-${node.id}`;

    cardByNodeId.set(node.id, { id: cardId, x, y, w: CARD_W, h: CARD_H });

    elements.push(
      baseElement(cardId, "rectangle", x, y, CARD_W, CARD_H, {
        strokeColor: node.data.isCurrent ? "#10b981" : "#52525b",
        backgroundColor: "#ffffff",
        strokeWidth: node.data.isCurrent ? 3 : 2,
        groupIds: [groupId],
      }),
    );

    elements.push(
      textElement(
        `title-${node.id}`,
        x + 12,
        y + 10,
        CARD_W - 24,
        22,
        node.data.title,
        15,
        "#18181b",
        { groupIds: [groupId] },
      ),
    );

    const snap = node.data.snapshot;
    const aspect =
      snap.screenWidth > 0 && snap.screenHeight > 0
        ? snap.screenWidth / snap.screenHeight
        : 9 / 19;
    const imgW = Math.min(CARD_W - IMG_PAD * 2, Math.round(IMG_H * aspect));
    const imgX = x + Math.round((CARD_W - imgW) / 2);
    const imgY = y + HEADER_H + IMG_PAD;

    files[fileId] = {
      mimeType: "image/png",
      id: fileId,
      dataURL: snap.screenDataUrl,
      created: Date.now(),
      lastRetrieved: Date.now(),
    };

    elements.push(
      baseElement(`img-${node.id}`, "image", imgX, imgY, imgW, IMG_H, {
        fileId,
        status: "saved",
        scale: [1, 1],
        strokeColor: "transparent",
        groupIds: [groupId],
      }),
    );

    if (node.data.note.trim()) {
      elements.push(
        baseElement(`note-bg-${node.id}`, "rectangle", x, y + CARD_H + 8, CARD_W, 44, {
          strokeColor: "#f59e0b",
          backgroundColor: "#fef3c7",
          strokeWidth: 1,
          groupIds: [groupId],
        }),
      );
      elements.push(
        textElement(
          `note-txt-${node.id}`,
          x + 8,
          y + CARD_H + 14,
          CARD_W - 16,
          32,
          node.data.note.trim(),
          11,
          "#92400e",
          { groupIds: [groupId] },
        ),
      );
    }
  }

  // 2. Convert each JourneyEdge into a colored whiteboard arrow + label text
  for (const edge of edges) {
    const src = cardByNodeId.get(edge.source);
    const tgt = cardByNodeId.get(edge.target);
    if (!src || !tgt) continue;

    const d = edge.data;
    const actionType = d?.actionType ?? "tap";
    const isBack = actionType === "back";
    const isHome = actionType === "home";
    const color = getActionColor(actionType);

    const startX = isBack ? src.x + src.w * 0.65 : src.x + src.w;
    const startY = isBack ? src.y + src.h : src.y + src.h * 0.5;
    const endX = isBack ? tgt.x + tgt.w * 0.35 : tgt.x;
    const endY = isBack ? tgt.y + tgt.h : tgt.y + tgt.h * 0.5;

    const dx = endX - startX;
    const dy = endY - startY;
    const midYOffset = isBack ? 60 : 0;

    const arrowId = `arrow-${edge.id}`;
    const labelId = `lbl-${edge.id}`;

    const coords = d?.scroll
      ? `(${d.scroll.x1},${d.scroll.y1}→${d.scroll.x2},${d.scroll.y2})`
      : d?.x !== undefined && d?.y !== undefined
        ? `(${d.x}, ${d.y})`
        : "";
    const parts = [`#${d?.stepNumber ?? "?"} ${d?.label ?? "Action"}`];
    if (coords) parts.push(coords);
    if (d?.note) parts.push(d.note);
    const labelText = parts.join("\n");

    elements.push(
      baseElement(
        arrowId,
        "arrow",
        startX,
        startY,
        Math.abs(dx) || 1,
        Math.abs(dy) || 1,
        {
          strokeColor: color,
          strokeWidth: 2,
          strokeStyle: isBack || isHome ? "dashed" : "solid",
          points: isBack
            ? [
                [0, 0],
                [dx / 2, dy / 2 + midYOffset],
                [dx, dy],
              ]
            : [
                [0, 0],
                [dx, dy],
              ],
          startBinding: { elementId: src.id, focus: 0, gap: 6 },
          endBinding: { elementId: tgt.id, focus: 0, gap: 6 },
          startArrowhead: null,
          endArrowhead: "arrow",
          boundElements: [{ id: labelId, type: "text" }],
        },
      ),
    );

    elements.push(
      textElement(
        labelId,
        startX + dx / 2 - 75,
        startY + dy / 2 + midYOffset - 16,
        150,
        42,
        labelText,
        12,
        color,
        {
          textAlign: "center",
          verticalAlign: "middle",
          containerId: arrowId,
        },
      ),
    );
  }

  return {
    type: "excalidraw",
    version: 2,
    source: "developer-utilities-kit-for-android",
    elements,
    appState: {
      gridSize: null,
      viewBackgroundColor: "#fafafa",
    },
    files,
  };
}

export function exportJourneyWhiteboard(
  nodes: JourneyNode[],
  edges: JourneyEdge[],
  currentScreenId?: string | null,
): string {
  const payload = buildExcalidrawPayload(nodes, edges);
  const blob = new Blob([JSON.stringify(payload)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const filename = buildJourneyExportFilename(nodes, "excalidraw", {
    currentScreenId,
  });
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
