import { useCallback, useState } from "react";
import { formatError, useUiStore } from "../../store/ui";
import { useUiJourneyStore } from "../../store/uiJourney";
import {
  exportGuideSlidesHtml,
  exportGuideSlidesPdf,
  exportGuideVideo,
} from "./journeyExportGuide";
import type { JourneyAudioConfig } from "./journeyAudio";
import {
  exportJourneyHighResPng,
  exportJourneyPdf,
} from "./journeyExportVisual";
import { buildJourneyGuide } from "./journeyGuide";
import {
  buildJourneyExportFilename,
  buildJourneyMermaid,
} from "./journeyIo";
import { exportJourneyWhiteboard } from "./journeyWhiteboard";
import type { JourneyExportPayload } from "./types";

export function useJourneyExports(onAfterImport: () => void) {
  const theme = useUiStore((s) => s.theme);
  const addToast = useUiStore((s) => s.addToast);

  const journeyName = useUiJourneyStore((s) => s.journeyName);
  const nodes = useUiJourneyStore((s) => s.nodes);
  const edges = useUiJourneyStore((s) => s.edges);
  const currentScreenId = useUiJourneyStore((s) => s.currentScreenId);
  const navigationStack = useUiJourneyStore((s) => s.navigationStack);
  const stepCounter = useUiJourneyStore((s) => s.stepCounter);
  const importJourney = useUiJourneyStore((s) => s.importJourney);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{
    percent: number;
    label: string;
  } | null>(null);

  const handleCopyMermaid = useCallback(async () => {
    if (nodes.length === 0) return;
    try {
      const md = buildJourneyMermaid(nodes, edges);
      await navigator.clipboard.writeText(md);
      addToast({
        kind: "success",
        title: "Copied Mermaid journey",
        message: `${nodes.length} screens · ${edges.length} steps`,
      });
    } catch {
      addToast({ kind: "error", title: "Failed to copy Mermaid" });
    }
  }, [nodes, edges, addToast]);

  const handleExportPng = useCallback(async () => {
    if (nodes.length === 0) return;
    setExporting(true);
    try {
      const file = await exportJourneyHighResPng(
        nodes,
        theme,
        2,
        currentScreenId,
      );
      addToast({ kind: "success", title: "Exported High-Res PNG", message: file });
    } catch (err) {
      addToast({
        kind: "error",
        title: "PNG export failed",
        message: formatError(err),
      });
    } finally {
      setExporting(false);
    }
  }, [nodes, theme, currentScreenId, addToast]);

  const handleExportPdf = useCallback(async () => {
    if (nodes.length === 0) return;
    setExporting(true);
    try {
      const file = await exportJourneyPdf(nodes, edges, theme, currentScreenId);
      addToast({ kind: "success", title: "Exported PDF Report", message: file });
    } catch (err) {
      addToast({
        kind: "error",
        title: "PDF export failed",
        message: formatError(err),
      });
    } finally {
      setExporting(false);
    }
  }, [nodes, edges, theme, currentScreenId, addToast]);

  const handleExportWhiteboard = useCallback(() => {
    if (nodes.length === 0) return;
    try {
      const file = exportJourneyWhiteboard(nodes, edges, currentScreenId);
      addToast({
        kind: "success",
        title: "Exported Excalidraw Whiteboard",
        message: `Drop ${file} into excalidraw.com or Obsidian`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Whiteboard export failed",
        message: formatError(err),
      });
    }
  }, [nodes, edges, currentScreenId, addToast]);

  const handleExportJson = useCallback(() => {
    if (nodes.length === 0) return;
    try {
      const payload: JourneyExportPayload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        currentScreenId,
        navigationStack,
        stepCounter,
        nodes,
        edges,
      };
      const blob = new Blob([JSON.stringify(payload)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const filename = buildJourneyExportFilename(nodes, "json", {
        currentScreenId,
      });
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast({
        kind: "success",
        title: "Journey exported to JSON",
        message: filename,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Export failed",
        message: formatError(err),
      });
    }
  }, [nodes, edges, currentScreenId, navigationStack, stepCounter, addToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as JourneyExportPayload;
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          throw new Error("Invalid journey JSON format.");
        }
        importJourney(parsed);
        onAfterImport();
        addToast({
          kind: "success",
          title: "Journey imported",
          message: `${parsed.nodes.length} screens · ${parsed.edges.length} steps`,
        });
      } catch (err) {
        addToast({
          kind: "error",
          title: "Import failed",
          message: formatError(err),
        });
      }
    },
    [importJourney, onAfterImport, addToast],
  );

  const handleExportSlidesPdf = useCallback(async () => {
    if (nodes.length === 0) return;
    setExporting(true);
    try {
      const guide = buildJourneyGuide(journeyName, nodes, edges);
      const file = await exportGuideSlidesPdf(
        guide,
        theme,
        nodes,
        currentScreenId,
      );
      addToast({
        kind: "success",
        title: "Exported Slide Deck (PDF)",
        message: file,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Slide PDF export failed",
        message: formatError(err),
      });
    } finally {
      setExporting(false);
    }
  }, [journeyName, nodes, edges, theme, currentScreenId, addToast]);

  const handleExportSlidesHtml = useCallback(async () => {
    if (nodes.length === 0) return;
    setExporting(true);
    try {
      const guide = buildJourneyGuide(journeyName, nodes, edges);
      const file = await exportGuideSlidesHtml(
        guide,
        theme,
        nodes,
        currentScreenId,
      );
      addToast({
        kind: "success",
        title: "Exported Interactive Slides (HTML)",
        message: file,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "HTML slides export failed",
        message: formatError(err),
      });
    } finally {
      setExporting(false);
    }
  }, [journeyName, nodes, edges, theme, currentScreenId, addToast]);

  const handleExportVideo = useCallback(
    async (secondsPerStep = 3, audio?: JourneyAudioConfig) => {
      if (nodes.length === 0) return;
      setExporting(true);
      setExportProgress({ percent: 0, label: "Preparing video…" });
      try {
        const guide = buildJourneyGuide(journeyName, nodes, edges);
        const file = await exportGuideVideo(
          guide,
          theme,
          nodes,
          currentScreenId,
          {
            secondsPerStep,
            audio,
            onProgress: (percent, label) =>
              setExportProgress({ percent, label }),
          },
        );
        addToast({
          kind: "success",
          title: "Exported Video Guideline (WebM)",
          message: file,
        });
      } catch (err) {
        addToast({
          kind: "error",
          title: "Video export failed",
          message: formatError(err),
        });
      } finally {
        setExporting(false);
        setExportProgress(null);
      }
    },
    [journeyName, nodes, edges, theme, currentScreenId, addToast],
  );

  return {
    exporting,
    exportProgress,
    handleCopyMermaid,
    handleExportPng,
    handleExportPdf,
    handleExportSlidesPdf,
    handleExportSlidesHtml,
    handleExportVideo,
    handleExportWhiteboard,
    handleExportJson,
    handleImportJson,
  };
}
