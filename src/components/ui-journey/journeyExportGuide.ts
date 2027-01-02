import { jsPDF } from "jspdf";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  drawCoverSlide,
  drawOutroSlide,
  drawStepSlide,
  preloadGuideImages,
} from "./guideCanvasRenderer";
import {
  prepareVideoAudioTrack,
  type JourneyAudioConfig,
  type PreparedVideoAudio,
} from "./journeyAudio";
import type { GuideDocument } from "./journeyGuide";
import { buildJourneyExportFilename } from "./journeyIo";
import type { JourneyNode } from "./types";

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function createSlideCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = SLIDE_WIDTH;
  canvas.height = SLIDE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is not available.");
  return { canvas, ctx };
}

export async function exportGuideSlidesPdf(
  guide: GuideDocument,
  theme: "light" | "dark",
  nodes: JourneyNode[],
  currentScreenId?: string | null,
): Promise<string> {
  if (guide.steps.length === 0) {
    throw new Error("No steps available to export.");
  }

  const images = await preloadGuideImages(guide);
  const { canvas, ctx } = createSlideCanvas();

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "px",
    format: [SLIDE_WIDTH, SLIDE_HEIGHT],
    hotfixes: ["px_scaling"],
  });

  // Slide 1: Cover
  drawCoverSlide(ctx, guide, images, theme);
  pdf.addImage(
    canvas.toDataURL("image/jpeg", 0.92),
    "JPEG",
    0,
    0,
    SLIDE_WIDTH,
    SLIDE_HEIGHT,
    undefined,
    "FAST",
  );

  // Step slides
  for (let i = 0; i < guide.steps.length; i++) {
    pdf.addPage([SLIDE_WIDTH, SLIDE_HEIGHT], "landscape");
    drawStepSlide(ctx, guide, i, images, theme, 0.35);
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.92),
      "JPEG",
      0,
      0,
      SLIDE_WIDTH,
      SLIDE_HEIGHT,
      undefined,
      "FAST",
    );
  }

  // Final outro slide
  pdf.addPage([SLIDE_WIDTH, SLIDE_HEIGHT], "landscape");
  drawOutroSlide(ctx, guide, theme);
  pdf.addImage(
    canvas.toDataURL("image/jpeg", 0.92),
    "JPEG",
    0,
    0,
    SLIDE_WIDTH,
    SLIDE_HEIGHT,
    undefined,
    "FAST",
  );

  const filename = buildJourneyExportFilename(nodes, "pdf", {
    currentScreenId,
    suffix: "-slides",
  });
  pdf.save(filename);
  return filename;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function exportGuideSlidesHtml(
  guide: GuideDocument,
  theme: "light" | "dark",
  nodes: JourneyNode[],
  currentScreenId?: string | null,
): Promise<string> {
  if (guide.steps.length === 0) {
    throw new Error("No steps available to export.");
  }

  const images = await preloadGuideImages(guide);
  const { canvas, ctx } = createSlideCanvas();
  const slides: { title: string; dataUrl: string }[] = [];

  drawCoverSlide(ctx, guide, images, theme);
  slides.push({ title: guide.title, dataUrl: canvas.toDataURL("image/jpeg", 0.9) });

  for (let i = 0; i < guide.steps.length; i++) {
    drawStepSlide(ctx, guide, i, images, theme, 0.35);
    slides.push({
      title: `Step ${guide.steps[i].index}: ${guide.steps[i].instruction}`,
      dataUrl: canvas.toDataURL("image/jpeg", 0.9),
    });
  }

  drawOutroSlide(ctx, guide, theme);
  slides.push({ title: "Complete", dataUrl: canvas.toDataURL("image/jpeg", 0.9) });

  const slidesJson = JSON.stringify(slides).replace(/</g, "\\u003c");
  const isDark = theme === "dark";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(guide.title)} — Interactive Guideline</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:${isDark ? "#09090b" : "#f1f5f9"};color:${isDark ? "#f4f4f5" : "#0f172a"};height:100vh;display:flex;flex-direction:column;overflow:hidden}
  header{display:flex;align-items:center;justify-content:space-between;padding:12px 20px;border-bottom:1px solid ${isDark ? "#27272a" : "#e2e8f0"};font-size:14px}
  main{flex:1;display:flex;align-items:center;justify-content:center;padding:20px;min-height:0}
  img{max-width:100%;max-height:100%;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.35)}
  footer{display:flex;align-items:center;justify-content:center;gap:12px;padding:14px;border-top:1px solid ${isDark ? "#27272a" : "#e2e8f0"}}
  button{background:${isDark ? "#18181b" : "#ffffff"};color:inherit;border:1px solid ${isDark ? "#3f3f46" : "#cbd5e1"};border-radius:8px;padding:8px 14px;cursor:pointer;font-size:13px;font-weight:600}
  button.primary{background:#10b981;border-color:#10b981;color:#fff}
  #counter{min-width:90px;text-align:center;font-size:13px;opacity:.8}
</style>
</head>
<body>
  <header><strong>${escapeHtml(guide.title)}</strong><span id="caption"></span></header>
  <main><img id="stage" alt="Slide" /></main>
  <footer>
    <button id="prev">← Prev</button>
    <span id="counter"></span>
    <button id="next" class="primary">Next →</button>
    <button id="play">Auto-Play</button>
  </footer>
<script>
  const slides=${slidesJson};
  let idx=0,timer=null;
  const img=document.getElementById('stage');
  const cap=document.getElementById('caption');
  const ctr=document.getElementById('counter');
  const playBtn=document.getElementById('play');
  function render(){
    img.src=slides[idx].dataUrl;
    cap.textContent=slides[idx].title;
    ctr.textContent=(idx+1)+' / '+slides.length;
  }
  function step(d){idx=(idx+d+slides.length)%slides.length;render();}
  document.getElementById('prev').onclick=()=>step(-1);
  document.getElementById('next').onclick=()=>step(1);
  playBtn.onclick=()=>{
    if(timer){clearInterval(timer);timer=null;playBtn.textContent='Auto-Play';}
    else{timer=setInterval(()=>step(1),3000);playBtn.textContent='Pause';}
  };
  window.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key===' ')step(1);
    if(e.key==='ArrowLeft')step(-1);
  });
  render();
</script>
</body>
</html>`;

  const filename = buildJourneyExportFilename(nodes, "html", {
    currentScreenId,
    suffix: "-slides",
  });
  triggerBlobDownload(new Blob([html], { type: "text/html;charset=utf-8" }), filename);
  return filename;
}

export interface VideoExportOptions {
  secondsPerStep?: number;
  fps?: number;
  audio?: JourneyAudioConfig;
  onProgress?: (percent: number, label: string) => void;
}

function pickSupportedVideoMime(withAudio: boolean): string {
  const candidates = withAudio
    ? [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
      ]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

export async function exportGuideVideo(
  guide: GuideDocument,
  theme: "light" | "dark",
  nodes: JourneyNode[],
  currentScreenId?: string | null,
  options?: VideoExportOptions,
): Promise<string> {
  if (guide.steps.length === 0) {
    throw new Error("No steps available to export.");
  }
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this WebView.");
  }

  const fps = options?.fps ?? 30;
  const coverSec = 1.8;
  const stepSec = options?.secondsPerStep ?? 3.0;
  const outroSec = 1.6;
  const totalSec = coverSec + guide.steps.length * stepSec + outroSec;

  options?.onProgress?.(2, "Loading screenshots…");
  const images = await preloadGuideImages(guide);
  const { canvas, ctx } = createSlideCanvas();

  let preparedAudio: PreparedVideoAudio | null = null;
  if (options?.audio && options.audio.themeId !== "none") {
    options?.onProgress?.(4, "Preparing audio theme…");
    preparedAudio = await prepareVideoAudioTrack(options.audio, totalSec);
  }

  const videoStream = canvas.captureStream(fps);
  const combinedStream = preparedAudio
    ? new MediaStream([
        ...videoStream.getVideoTracks(),
        ...preparedAudio.stream.getAudioTracks(),
      ])
    : videoStream;

  const mimeType = pickSupportedVideoMime(Boolean(preparedAudio));
  const recorder = mimeType
    ? new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
        ...(preparedAudio ? { audioBitsPerSecond: 128_000 } : {}),
      })
    : new MediaRecorder(combinedStream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () =>
      resolve(new Blob(chunks, { type: mimeType || "video/webm" }));
    recorder.onerror = () => reject(new Error("Video recording failed."));
  });

  try {
    recorder.start();
    preparedAudio?.start();

    const startMs = performance.now();
    const frameIntervalMs = 1000 / fps;

    await new Promise<void>((resolve) => {
      const tick = () => {
        const elapsedSec = (performance.now() - startMs) / 1000;
        if (elapsedSec >= totalSec) {
          drawOutroSlide(ctx, guide, theme);
          options?.onProgress?.(98, "Finalizing video…");
          resolve();
          return;
        }

        if (elapsedSec < coverSec) {
          drawCoverSlide(ctx, guide, images, theme);
          options?.onProgress?.(
            Math.min(95, Math.round((elapsedSec / totalSec) * 100)),
            "Recording title slide…",
          );
        } else if (elapsedSec < coverSec + guide.steps.length * stepSec) {
          const stepElapsed = elapsedSec - coverSec;
          const stepIdx = Math.min(
            guide.steps.length - 1,
            Math.floor(stepElapsed / stepSec),
          );
          const animProgress = (stepElapsed - stepIdx * stepSec) / stepSec;
          drawStepSlide(ctx, guide, stepIdx, images, theme, animProgress);
          options?.onProgress?.(
            Math.min(95, Math.round((elapsedSec / totalSec) * 100)),
            `Recording step ${stepIdx + 1}/${guide.steps.length}…`,
          );
        } else {
          drawOutroSlide(ctx, guide, theme);
          options?.onProgress?.(
            Math.min(97, Math.round((elapsedSec / totalSec) * 100)),
            "Recording closing slide…",
          );
        }

        window.setTimeout(tick, frameIntervalMs);
      };
      tick();
    });

    recorder.stop();
    const blob = await stopped;

    const filename = buildJourneyExportFilename(nodes, "webm", {
      currentScreenId,
      suffix: "-guideline",
    });
    triggerBlobDownload(blob, filename);
    options?.onProgress?.(100, "Done");
    return filename;
  } finally {
    preparedAudio?.stop();
    videoStream.getTracks().forEach((t) => t.stop());
  }
}
