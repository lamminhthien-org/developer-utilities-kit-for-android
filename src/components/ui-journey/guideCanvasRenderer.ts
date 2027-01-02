import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  drawBackdrop,
  drawPhoneFrame,
  drawWrappedText,
  getSlidePalette,
  preloadGuideImages,
  roundRectPath,
} from "./guideCanvasPrimitives";
import type { GuideDocument, GuideStep } from "./journeyGuide";
import { getActionColor } from "./journeyTransition";

export { SLIDE_HEIGHT, SLIDE_WIDTH, preloadGuideImages };

function drawStepOverlay(
  ctx: CanvasRenderingContext2D,
  step: GuideStep,
  rect: { imgX: number; imgY: number; imgW: number; imgH: number },
  animProgress: number,
) {
  const spot = step.hotspot;
  const snap = step.sourceNode.data.snapshot;
  if (!spot || snap.screenWidth <= 0 || snap.screenHeight <= 0) return;

  const sx = rect.imgW / snap.screenWidth;
  const sy = rect.imgH / snap.screenHeight;
  const color =
    step.actionType === "finish"
      ? "#10b981"
      : getActionColor(step.actionType);

  ctx.save();
  roundRectPath(ctx, rect.imgX, rect.imgY, rect.imgW, rect.imgH, 18);
  ctx.clip();

  if (spot.bounds && spot.bounds.width > 0 && spot.bounds.height > 0) {
    const bx = rect.imgX + spot.bounds.left * sx;
    const by = rect.imgY + spot.bounds.top * sy;
    const bw = spot.bounds.width * sx;
    const bh = spot.bounds.height * sy;
    roundRectPath(ctx, bx, by, bw, bh, 8);
    ctx.fillStyle = `${color}38`;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  if (spot.scroll) {
    const x1 = rect.imgX + spot.scroll.x1 * sx;
    const y1 = rect.imgY + spot.scroll.y1 * sy;
    const x2 = rect.imgX + spot.scroll.x2 * sx;
    const y2 = rect.imgY + spot.scroll.y2 * sy;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);

    const swipeT = Math.min(1, Math.max(0, (animProgress % 0.7) / 0.7));
    const cx = x1 + (x2 - x1) * swipeT;
    const cy = y1 + (y2 - y1) * swipeT;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = `${color}55`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  } else {
    const tx = rect.imgX + spot.x * sx;
    const ty = rect.imgY + spot.y * sy;
    const pulse = 1 + 0.55 * Math.sin(animProgress * Math.PI * 2);

    ctx.beginPath();
    ctx.arc(tx, ty, 22 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = `${color}30`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(tx, ty, 15, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 13px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(step.index), tx, ty);
  }
  ctx.restore();
}

export function drawCoverSlide(
  ctx: CanvasRenderingContext2D,
  guide: GuideDocument,
  images: Map<string, HTMLImageElement>,
  theme: "light" | "dark",
) {
  const palette = getSlidePalette(theme);
  drawBackdrop(ctx, palette);

  const coverPill = "STEP-BY-STEP GUIDELINE";
  ctx.font = "700 15px -apple-system, BlinkMacSystemFont, sans-serif";
  const coverPillW = Math.ceil(ctx.measureText(coverPill).width) + 36;
  roundRectPath(ctx, 76, 128, coverPillW, 36, 18);
  ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
  ctx.fill();
  ctx.fillStyle = palette.accent;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(coverPill, 94, 146);

  ctx.fillStyle = palette.text;
  ctx.font = "800 52px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textBaseline = "top";
  const nextY = drawWrappedText(ctx, guide.title, 76, 190, 680, 62, 3);

  ctx.fillStyle = palette.muted;
  ctx.font = "500 20px -apple-system, BlinkMacSystemFont, sans-serif";
  const metaParts = [
    `${guide.steps.length} step${guide.steps.length === 1 ? "" : "s"}`,
    `${guide.screenCount} screen${guide.screenCount === 1 ? "" : "s"}`,
  ];
  if (guide.packageName) metaParts.push(guide.packageName);
  ctx.fillText(metaParts.join("  ·  "), 76, nextY + 24);

  const firstImg = guide.steps[0]
    ? images.get(guide.steps[0].sourceNode.data.snapshot.screenDataUrl)
    : undefined;
  drawPhoneFrame(ctx, firstImg, 820, 74, 380, 572, palette);
}

export function drawStepSlide(
  ctx: CanvasRenderingContext2D,
  guide: GuideDocument,
  stepIndex: number,
  images: Map<string, HTMLImageElement>,
  theme: "light" | "dark",
  animProgress = 0.25,
) {
  const step = guide.steps[stepIndex];
  if (!step) return;
  const palette = getSlidePalette(theme);
  drawBackdrop(ctx, palette);

  const actionColor =
    step.actionType === "finish"
      ? palette.accent
      : getActionColor(step.actionType);

  const srcImg = images.get(step.sourceNode.data.snapshot.screenDataUrl);
  const phoneRect = drawPhoneFrame(ctx, srcImg, 64, 52, 420, 608, palette);
  drawStepOverlay(ctx, step, phoneRect, animProgress);

  const rx = 532;
  const rw = 684;

  roundRectPath(ctx, rx, 76, 132, 38, 19);
  ctx.fillStyle = actionColor;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 16px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`STEP ${step.index} / ${guide.steps.length}`, rx + 66, 95);

  roundRectPath(ctx, rx + 144, 76, 128, 38, 19);
  ctx.fillStyle = `${actionColor}22`;
  ctx.fill();
  ctx.fillStyle = actionColor;
  ctx.fillText(step.actionBadge.toUpperCase(), rx + 208, 95);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = palette.text;
  ctx.font = "800 40px -apple-system, BlinkMacSystemFont, sans-serif";
  const afterTitleY = drawWrappedText(
    ctx,
    step.instruction,
    rx,
    144,
    rw,
    50,
    3,
  );

  ctx.fillStyle = palette.muted;
  ctx.font = "500 18px -apple-system, BlinkMacSystemFont, sans-serif";
  const screenSubtitle = step.targetNode
    ? `${step.sourceNode.data.title}  →  ${step.targetNode.data.title}`
    : step.sourceNode.data.title;
  ctx.fillText(screenSubtitle, rx, afterTitleY + 14);

  if (step.note) {
    const noteY = afterTitleY + 62;
    roundRectPath(ctx, rx, noteY, rw, 136, 16);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = "700 13px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("TIP / NOTE", rx + 22, noteY + 18);

    ctx.fillStyle = palette.text;
    ctx.font = "500 19px -apple-system, BlinkMacSystemFont, sans-serif";
    drawWrappedText(ctx, step.note, rx + 22, noteY + 44, rw - 44, 28, 3);
  }

  if (step.targetNode && step.targetNode.id !== step.sourceNode.id) {
    const tgtImg = images.get(step.targetNode.data.snapshot.screenDataUrl);
    ctx.fillStyle = palette.muted;
    ctx.font = "600 13px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("NEXT SCREEN", rx, 488);
    drawPhoneFrame(ctx, tgtImg, rx, 510, 120, 152, palette);
    ctx.fillStyle = palette.text;
    ctx.font = "600 17px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(step.targetNode.data.title, rx + 136, 566);
  }

  const barY = SLIDE_HEIGHT - 16;
  ctx.fillStyle = palette.border;
  ctx.fillRect(0, barY, SLIDE_WIDTH, 16);
  const progressRatio =
    (stepIndex + Math.min(1, animProgress)) / guide.steps.length;
  ctx.fillStyle = actionColor;
  ctx.fillRect(0, barY, SLIDE_WIDTH * Math.min(1, progressRatio), 16);
}

export function drawOutroSlide(
  ctx: CanvasRenderingContext2D,
  guide: GuideDocument,
  theme: "light" | "dark",
) {
  const palette = getSlidePalette(theme);
  drawBackdrop(ctx, palette);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.accent;
  ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("GUIDELINE COMPLETE", SLIDE_WIDTH / 2, 260);

  ctx.fillStyle = palette.text;
  ctx.font = "800 46px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(guide.title, SLIDE_WIDTH / 2, 330);

  ctx.fillStyle = palette.muted;
  ctx.font = "500 20px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(
    `${guide.steps.length} steps documented · Generated with ADB GUI Toolkit`,
    SLIDE_WIDTH / 2,
    400,
  );
}
