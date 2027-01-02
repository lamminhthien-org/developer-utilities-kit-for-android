import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileCode2,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
} from "lucide-react";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  drawCoverSlide,
  drawOutroSlide,
  drawStepSlide,
  preloadGuideImages,
} from "./guideCanvasRenderer";
import { JourneyAudioPicker } from "./JourneyAudioPicker";
import { resolveAudioSource, type JourneyAudioConfig } from "./journeyAudio";
import type { GuideDocument } from "./journeyGuide";

interface JourneySlideViewerProps {
  guide: GuideDocument;
  theme: "light" | "dark";
  initialSlideIndex?: number;
  audio: JourneyAudioConfig;
  exporting: boolean;
  exportProgress: { percent: number; label: string } | null;
  onChangeAudio: (audio: JourneyAudioConfig) => void;
  onExportSlidesPdf: () => void;
  onExportSlidesHtml: () => void;
  onExportVideo: (secondsPerStep: number) => void;
}

export function JourneySlideViewer({
  guide,
  theme,
  initialSlideIndex = 0,
  audio,
  exporting,
  exportProgress,
  onChangeAudio,
  onExportSlidesPdf,
  onExportSlidesHtml,
  onExportVideo,
}: JourneySlideViewerProps) {
  // Slides: 0 = Cover, 1..N = Steps, N+1 = Outro
  const totalSlides = guide.steps.length + 2;
  const [slideIdx, setSlideIdx] = useState(() =>
    Math.min(Math.max(0, initialSlideIndex), totalSlides - 1),
  );
  const [playing, setPlaying] = useState(false);
  const [secondsPerStep, setSecondsPerStep] = useState(3);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(
    () => new Map(),
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const audioSrc = resolveAudioSource(audio);

  useEffect(() => {
    setSlideIdx((prev) => Math.min(prev, Math.max(0, totalSlides - 1)));
  }, [totalSlides]);

  useEffect(() => {
    let cancelled = false;
    void preloadGuideImages(guide).then((map) => {
      if (!cancelled) setImages(map);
    });
    return () => {
      cancelled = true;
    };
  }, [guide]);

  // Animate active slide on the 16:9 preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      const animProgress = (elapsedSec % secondsPerStep) / secondsPerStep;

      if (slideIdx === 0) {
        drawCoverSlide(ctx, guide, images, theme);
      } else if (slideIdx <= guide.steps.length) {
        drawStepSlide(ctx, guide, slideIdx - 1, images, theme, animProgress);
      } else {
        drawOutroSlide(ctx, guide, theme);
      }

      if (slideIdx > 0 && slideIdx <= guide.steps.length) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [guide, images, slideIdx, theme, secondsPerStep]);

  // Auto-play timer
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % totalSlides);
    }, secondsPerStep * 1000);
    return () => window.clearInterval(timer);
  }, [playing, secondsPerStep, totalSlides]);

  // Sync background music theme with Auto-Play
  useEffect(() => {
    if (!playing || !audioSrc) {
      if (bgmRef.current) {
        bgmRef.current.pause();
      }
      return;
    }
    let el = bgmRef.current;
    if (!el) {
      el = new Audio();
      el.loop = true;
      bgmRef.current = el;
    }
    const targetHref = new URL(audioSrc, window.location.href).href;
    if (el.src !== targetHref) {
      el.src = audioSrc;
      el.currentTime = 0;
    }
    el.volume = audio.volume;
    void el.play().catch(() => {});
  }, [playing, audioSrc, audio.volume]);

  useEffect(() => {
    return () => {
      if (bgmRef.current) {
        bgmRef.current.pause();
        bgmRef.current = null;
      }
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setSlideIdx((i) => Math.min(totalSlides - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [totalSlides]);

  const slideLabels = useMemo(() => {
    const list = ["Cover"];
    for (const step of guide.steps) {
      list.push(`Step ${step.index}`);
    }
    list.push("Finish");
    return list;
  }, [guide.steps]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            Slide {slideIdx + 1} / {totalSlides}
          </span>
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {slideLabels[slideIdx]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <JourneyAudioPicker
            audio={audio}
            slideshowPlaying={playing}
            onChange={onChangeAudio}
          />

          <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
            <span className="text-zinc-500">Pace</span>
            <select
              value={secondsPerStep}
              onChange={(e) => setSecondsPerStep(Number(e.target.value))}
              className="bg-transparent font-medium text-zinc-800 outline-none dark:text-zinc-200"
              title="Seconds per step for Auto-Play and Video Export"
            >
              <option value={2}>2s / step</option>
              <option value={3}>3s / step</option>
              <option value={4}>4s / step</option>
              <option value={5}>5s / step</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onExportSlidesPdf}
            disabled={exporting}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileText className="h-3.5 w-3.5 text-rose-500" />
            Slides PDF
          </button>

          <button
            type="button"
            onClick={onExportSlidesHtml}
            disabled={exporting}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileCode2 className="h-3.5 w-3.5 text-sky-500" />
            HTML Deck
          </button>

          <button
            type="button"
            onClick={() => onExportVideo(secondsPerStep)}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-medium text-white shadow-sm hover:bg-violet-500 disabled:opacity-50"
          >
            {exporting && exportProgress ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            {exporting && exportProgress
              ? `${exportProgress.label} (${exportProgress.percent}%)`
              : "Export Video (WebM)"}
          </button>
        </div>
      </div>

      {/* 16:9 Slide Stage */}
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <canvas
          ref={canvasRef}
          width={SLIDE_WIDTH}
          height={SLIDE_HEIGHT}
          className="max-h-full max-w-full rounded-xl border border-zinc-200 shadow-xl dark:border-zinc-800"
          style={{ aspectRatio: "16 / 9" }}
        />
      </div>

      {/* Playback Controls & Filmstrip */}
      <div className="flex flex-col gap-2 border-t border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            disabled={slideIdx === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </button>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500"
          >
            {playing ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Auto-Play
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.min(totalSlides - 1, i + 1))}
            disabled={slideIdx === totalSlides - 1}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Slide pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {slideLabels.map((label, idx) => (
            <button
              key={`${label}-${idx}`}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                idx === slideIdx
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              {idx + 1}. {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
