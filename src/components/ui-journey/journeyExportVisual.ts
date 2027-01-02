import { getNodesBounds, getViewportForBounds } from "@xyflow/react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import { shortClassName } from "../ui-inspector/treeUtils";
import { buildJourneyExportFilename } from "./journeyIo";
import type { JourneyEdge, JourneyNode } from "./types";

function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function renderJourneyPngDataUrl(
  nodes: JourneyNode[],
  theme: "light" | "dark",
  pixelRatio = 2,
): Promise<{ dataUrl: string; width: number; height: number }> {
  if (nodes.length === 0) {
    throw new Error("No screens to export.");
  }
  const viewportEl = document.querySelector<HTMLElement>(
    ".react-flow__viewport",
  );
  if (!viewportEl) {
    throw new Error("React Flow canvas viewport not found.");
  }

  const bounds = getNodesBounds(nodes);
  const padX = 140;
  const padTop = 100;
  const padBottom = 180; // Extra room for bottom Back arrows & self-loops
  const width = Math.max(960, Math.ceil(bounds.width + padX * 2));
  const height = Math.max(640, Math.ceil(bounds.height + padTop + padBottom));

  const viewport = getViewportForBounds(
    {
      x: bounds.x - padX * 0.4,
      y: bounds.y - padTop * 0.4,
      width: bounds.width + padX * 0.8,
      height: bounds.height + (padTop + padBottom) * 0.65,
    },
    width,
    height,
    0.2,
    2,
    0.06,
  );

  const backgroundColor = theme === "dark" ? "#09090b" : "#fafafa";

  const dataUrl = await toPng(viewportEl, {
    backgroundColor,
    width,
    height,
    pixelRatio,
    cacheBust: true,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  });

  return { dataUrl, width, height };
}

export async function exportJourneyHighResPng(
  nodes: JourneyNode[],
  theme: "light" | "dark",
  pixelRatio = 2,
  currentScreenId?: string | null,
): Promise<string> {
  const { dataUrl } = await renderJourneyPngDataUrl(nodes, theme, pixelRatio);
  const filename = buildJourneyExportFilename(nodes, "png", {
    currentScreenId,
    suffix: "-hd",
  });
  triggerDownload(dataUrl, filename);
  return filename;
}

export async function exportJourneyPdf(
  nodes: JourneyNode[],
  edges: JourneyEdge[],
  theme: "light" | "dark",
  currentScreenId?: string | null,
): Promise<string> {
  const { dataUrl, width, height } = await renderJourneyPngDataUrl(
    nodes,
    theme,
    2,
  );

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 32;

  // Page 1: Header + High-Res Flowchart
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(24, 24, 27);
  pdf.text("UI User Journey Flowchart", margin, margin + 12);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(113, 113, 122);
  pdf.text(
    `${nodes.length} screen${nodes.length === 1 ? "" : "s"}  ·  ${edges.length} step${edges.length === 1 ? "" : "s"}  ·  Exported ${new Date().toLocaleString()}`,
    margin,
    margin + 27,
  );

  const imgTop = margin + 40;
  const maxImgW = pageW - margin * 2;
  const maxImgH = pageH - imgTop - margin;
  const scale = Math.min(maxImgW / width, maxImgH / height);
  const drawW = width * scale;
  const drawH = height * scale;
  const drawX = margin + (maxImgW - drawW) / 2;
  const drawY = imgTop + (maxImgH - drawH) / 2;

  pdf.addImage(dataUrl, "PNG", drawX, drawY, drawW, drawH, undefined, "FAST");

  // Page 2+: Structured Steps & Selectors Reference
  if (edges.length > 0 || nodes.some((n) => n.data.note)) {
    pdf.addPage("a4", "landscape");
    let y = margin + 10;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageH - margin) {
        pdf.addPage("a4", "landscape");
        y = margin + 10;
      }
    };

    const nodeTitle = (id: string) =>
      nodes.find((n) => n.id === id)?.data.title ?? id;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.setTextColor(24, 24, 27);
    pdf.text("Steps, Coordinates & Selectors", margin, y);
    y += 22;

    for (const edge of edges) {
      const d = edge.data;
      if (!d) continue;
      ensureSpace(46);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(16, 120, 82);
      const header = `#${d.stepNumber} [${d.actionType.toUpperCase()}] ${nodeTitle(edge.source)} -> ${nodeTitle(edge.target)} : ${d.label}`;
      pdf.text(header, margin, y);
      y += 13;

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(63, 63, 70);

      const details: string[] = [];
      if (d.scroll) {
        details.push(
          `Swipe: (${d.scroll.x1}, ${d.scroll.y1}) -> (${d.scroll.x2}, ${d.scroll.y2}) · ${d.scroll.durationMs}ms`,
        );
      } else if (d.x !== undefined && d.y !== undefined) {
        details.push(`Tap: (${d.x}, ${d.y})`);
      }
      if (d.elementMeta?.className) {
        details.push(`View: ${shortClassName(d.elementMeta.className)}`);
      }
      if (d.elementMeta?.xpath) {
        details.push(`XPath: ${d.elementMeta.xpath}`);
      }
      if (details.length > 0) {
        const lines = pdf.splitTextToSize(details.join("  |  "), pageW - margin * 2 - 12);
        pdf.text(lines, margin + 12, y);
        y += lines.length * 11;
      }

      if (d.note) {
        pdf.setTextColor(180, 83, 9);
        const noteLines = pdf.splitTextToSize(
          `Note: ${d.note}`,
          pageW - margin * 2 - 12,
        );
        pdf.text(noteLines, margin + 12, y);
        y += noteLines.length * 11;
      }

      y += 8;
    }

    const notedScreens = nodes.filter((n) => n.data.note.trim());
    if (notedScreens.length > 0) {
      ensureSpace(36);
      y += 6;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.setTextColor(24, 24, 27);
      pdf.text("Screen Notes", margin, y);
      y += 18;

      for (const n of notedScreens) {
        ensureSpace(26);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9.5);
        pdf.setTextColor(24, 24, 27);
        pdf.text(`${n.data.title}:`, margin, y);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(63, 63, 70);
        const lines = pdf.splitTextToSize(n.data.note, pageW - margin * 2 - 90);
        pdf.text(lines, margin + 85, y);
        y += Math.max(15, lines.length * 11 + 5);
      }
    }
  }

  const filename = buildJourneyExportFilename(nodes, "pdf", {
    currentScreenId,
  });
  pdf.save(filename);
  return filename;
}
