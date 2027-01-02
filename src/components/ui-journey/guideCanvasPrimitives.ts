import type { GuideDocument } from "./journeyGuide";

export const SLIDE_WIDTH = 1280;
export const SLIDE_HEIGHT = 720;

export interface SlidePalette {
  bg: string;
  bgAccent: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  phoneFrame: string;
}

export function getSlidePalette(theme: "light" | "dark"): SlidePalette {
  if (theme === "dark") {
    return {
      bg: "#09090b",
      bgAccent: "#111827",
      card: "#18181b",
      border: "#27272a",
      text: "#fafafa",
      muted: "#a1a1aa",
      accent: "#10b981",
      phoneFrame: "#1f2937",
    };
  }
  return {
    bg: "#f8fafc",
    bgAccent: "#ecfdf5",
    card: "#ffffff",
    border: "#e2e8f0",
    text: "#0f172a",
    muted: "#475569",
    accent: "#059669",
    phoneFrame: "#0f172a",
  };
}

export async function preloadGuideImages(
  guide: GuideDocument,
): Promise<Map<string, HTMLImageElement>> {
  const urls = new Set<string>();
  for (const step of guide.steps) {
    urls.add(step.sourceNode.data.snapshot.screenDataUrl);
    if (step.targetNode) {
      urls.add(step.targetNode.data.snapshot.screenDataUrl);
    }
  }
  const map = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(urls).map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            map.set(url, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        }),
    ),
  );
  return map;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !current) {
      current = test;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  const clipped = lines.slice(0, maxLines);
  clipped.forEach((line, idx) => {
    const out =
      idx === maxLines - 1 && lines.length > maxLines ? `${line}…` : line;
    ctx.fillText(out, x, y + idx * lineHeight);
  });
  return y + clipped.length * lineHeight;
}

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  palette: SlidePalette,
) {
  const grad = ctx.createLinearGradient(0, 0, SLIDE_WIDTH, SLIDE_HEIGHT);
  grad.addColorStop(0, palette.bg);
  grad.addColorStop(1, palette.bgAccent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SLIDE_WIDTH, SLIDE_HEIGHT);

  const glow = ctx.createRadialGradient(220, 120, 20, 220, 120, 420);
  glow.addColorStop(0, "rgba(16, 185, 129, 0.12)");
  glow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SLIDE_WIDTH, SLIDE_HEIGHT);
}

export function drawPhoneFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  palette: SlidePalette,
): { imgX: number; imgY: number; imgW: number; imgH: number } {
  const naturalAspect =
    img && img.naturalWidth > 0 && img.naturalHeight > 0
      ? img.naturalWidth / img.naturalHeight
      : 9 / 19;

  const pad = 12;
  const maxW = boxW - pad * 2;
  const maxH = boxH - pad * 2;
  let imgW = maxW;
  let imgH = imgW / naturalAspect;
  if (imgH > maxH) {
    imgH = maxH;
    imgW = imgH * naturalAspect;
  }

  const frameW = imgW + pad * 2;
  const frameH = imgH + pad * 2;
  const frameX = boxX + (boxW - frameW) / 2;
  const frameY = boxY + (boxH - frameH) / 2;
  const imgX = frameX + pad;
  const imgY = frameY + pad;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, frameX, frameY, frameW, frameH, 28);
  ctx.fillStyle = palette.phoneFrame;
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, imgX, imgY, imgW, imgH, 18);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#000000";
  ctx.fillRect(imgX, imgY, imgW, imgH);
  if (img) {
    ctx.drawImage(img, imgX, imgY, imgW, imgH);
  }
  ctx.restore();

  return { imgX, imgY, imgW, imgH };
}
