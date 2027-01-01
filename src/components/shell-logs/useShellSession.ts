import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/tauri";
import { formatError, useUiStore } from "../../store/ui";
import type { ShellEntry } from "./constants";

export function useShellSession(activeSerial: string | null) {
  const addToast = useUiStore((s) => s.addToast);

  const [shellHistoryByDevice, setShellHistoryByDevice] = useState<
    Record<string, ShellEntry[]>
  >({});
  const [cmdInput, setCmdInput] = useState("");
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [shellBusy, setShellBusy] = useState(false);
  const shellEndRef = useRef<HTMLDivElement | null>(null);

  const currentShellEntries = activeSerial
    ? shellHistoryByDevice[activeSerial] ?? []
    : [];

  useEffect(() => {
    shellEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentShellEntries.length]);

  const executeShell = async (rawCmd?: string) => {
    const command = (rawCmd ?? cmdInput).trim();
    if (!activeSerial || !command) return;

    setShellBusy(true);
    setCmdInput("");
    setHistoryIdx(-1);
    setCmdHistory((prev) => [command, ...prev.filter((c) => c !== command)].slice(0, 50));

    try {
      const res = await api.runShellCommand(activeSerial, command);
      const entry: ShellEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        command,
        output: res.stdout,
        stderr: res.stderr,
        success: res.success,
        timestamp: new Date().toLocaleTimeString(),
      };
      setShellHistoryByDevice((prev) => ({
        ...prev,
        [activeSerial]: [...(prev[activeSerial] ?? []), entry].slice(-200),
      }));
    } catch (err) {
      const entry: ShellEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        command,
        output: "",
        stderr: formatError(err),
        success: false,
        timestamp: new Date().toLocaleTimeString(),
      };
      setShellHistoryByDevice((prev) => ({
        ...prev,
        [activeSerial]: [...(prev[activeSerial] ?? []), entry].slice(-200),
      }));
    } finally {
      setShellBusy(false);
    }
  };

  const handleOpenExternalShell = async () => {
    if (!activeSerial) return;
    try {
      await api.openExternalShell(activeSerial);
      addToast({
        kind: "success",
        title: "Opened external shell",
        message: `Connected to ${activeSerial}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Could not open terminal",
        message: formatError(err),
      });
    }
  };

  const handleCopyShellOutput = async () => {
    const text = currentShellEntries
      .map((e) => `$ ${e.command}\n${e.output}${e.stderr ? `\n${e.stderr}` : ""}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "success", title: "Copied shell output" });
    } catch {
      addToast({ kind: "error", title: "Clipboard copy failed" });
    }
  };

  const clearShellOutput = () => {
    if (!activeSerial) return;
    setShellHistoryByDevice((prev) => ({ ...prev, [activeSerial]: [] }));
  };

  return {
    currentShellEntries,
    cmdInput,
    setCmdInput,
    cmdHistory,
    historyIdx,
    setHistoryIdx,
    shellBusy,
    shellEndRef,
    executeShell,
    handleOpenExternalShell,
    handleCopyShellOutput,
    clearShellOutput,
  };
}

export type ShellSessionState = ReturnType<typeof useShellSession>;
