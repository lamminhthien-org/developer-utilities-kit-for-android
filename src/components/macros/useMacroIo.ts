import { useEffect } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api } from "../../lib/tauri";
import type { MacroScript } from "../../lib/types";
import { useMacroStore } from "../../store/macro";
import { formatError, useUiStore } from "../../store/ui";

export function useMacroIo(activeSerial: string | null) {
  const addToast = useUiStore((s) => s.addToast);
  const script = useMacroStore((s) => s.script);
  const isRecording = useMacroStore((s) => s.isRecording);
  const loops = useMacroStore((s) => s.loops);
  const speed = useMacroStore((s) => s.speed);

  const setScript = useMacroStore((s) => s.setScript);
  const setIsRecording = useMacroStore((s) => s.setIsRecording);
  const setIsPlaying = useMacroStore((s) => s.setIsPlaying);
  const setPlaybackEvent = useMacroStore((s) => s.setPlaybackEvent);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    api
      .onMacroPlaybackEvent((evt) => {
        if (cancelled) return;
        setPlaybackEvent(evt);
        if (
          evt.status === "completed" ||
          evt.status === "stopped" ||
          evt.status === "error"
        ) {
          setIsPlaying(false);
          if (evt.status === "completed") {
            addToast({ kind: "success", title: "Macro completed" });
          } else if (evt.status === "error") {
            addToast({
              kind: "error",
              title: "Macro playback error",
              message: evt.message,
            });
          }
        }
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [setPlaybackEvent, setIsPlaying, addToast]);

  const handleToggleRecord = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "Select an active device first" });
      return;
    }
    try {
      if (!isRecording) {
        await api.startMacroRecording(activeSerial);
        setIsRecording(true);
        addToast({
          kind: "info",
          title: "Recording started",
          message: "Tap or swipe on your device, then press Stop.",
        });
      } else {
        const recorded = await api.stopMacroRecording(script.name);
        setIsRecording(false);
        setScript(recorded);
        addToast({
          kind: "success",
          title: "Recording saved",
          message: `${recorded.actions.length} actions captured.`,
        });
      }
    } catch (err) {
      setIsRecording(false);
      addToast({
        kind: "error",
        title: "Macro recording error",
        message: formatError(err),
      });
    }
  };

  const handlePlay = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "Select an active device first" });
      return;
    }
    if (script.actions.length === 0) {
      addToast({ kind: "warning", title: "Macro has no actions" });
      return;
    }
    try {
      setIsPlaying(true);
      await api.playMacro({ serial: activeSerial, script, loops, speed });
    } catch (err) {
      setIsPlaying(false);
      addToast({
        kind: "error",
        title: "Failed to start macro",
        message: formatError(err),
      });
    }
  };

  const handleStop = async () => {
    try {
      await api.stopMacroPlayback();
      setIsPlaying(false);
      addToast({ kind: "info", title: "Playback stopped" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Stop failed",
        message: formatError(err),
      });
    }
  };

  const handleImportJson = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (typeof selected !== "string") return;
      const loaded: MacroScript = await api.loadMacroJson(selected);
      setScript(loaded);
      addToast({
        kind: "success",
        title: "Macro imported",
        message: `${loaded.name} (${loaded.actions.length} actions)`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Import failed",
        message: formatError(err),
      });
    }
  };

  const handleExportJson = async () => {
    try {
      const selected = await save({
        defaultPath: `${script.name.toLowerCase().replace(/\s+/g, "-") || "macro"}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (typeof selected !== "string") return;
      await api.saveMacroJson(selected, script);
      addToast({ kind: "success", title: "Macro exported", message: selected });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Export failed",
        message: formatError(err),
      });
    }
  };

  return {
    handleToggleRecord,
    handlePlay,
    handleStop,
    handleImportJson,
    handleExportJson,
  };
}
