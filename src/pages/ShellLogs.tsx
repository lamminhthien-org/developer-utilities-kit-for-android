import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  Filter,
  FilterX,
  Play,
  ScrollText,
  Search,
  Send,
  Square,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type { AppPackage, LogcatEntry } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

interface ShellEntry {
  id: string;
  command: string;
  output: string;
  stderr: string;
  success: boolean;
  timestamp: string;
}

const QUICK_COMMANDS = [
  "getprop ro.build.version.release",
  "wm size",
  "df -h",
  "ps -A | head -n 25",
  "pm list packages -3",
  "ip addr show wlan0",
  "logcat -b crash -d -v time",
];

const MAX_LOGCAT = 2500;

const LEVEL_BADGE: Record<string, string> = {
  V: "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  D: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  I: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  W: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  E: "bg-red-500/15 text-red-700 dark:text-red-400",
  F: "bg-rose-600/25 text-rose-700 dark:text-rose-300",
};

type LevelFilter = "ALL" | "V" | "D" | "I" | "W" | "E" | "F";

const LEVEL_RANK: Record<string, number> = {
  V: 0,
  D: 1,
  I: 2,
  W: 3,
  E: 4,
  F: 5,
};

const LEVEL_META: Record<
  LevelFilter,
  { label: string; description: string; activeClass: string }
> = {
  ALL: {
    label: "All",
    description: "Show logs from every severity level",
    activeClass: "bg-emerald-500 text-white",
  },
  V: {
    label: "Verbose",
    description: "Verbose (V) — Most detailed tracing used during development",
    activeClass: "bg-zinc-600 text-white dark:bg-zinc-500",
  },
  D: {
    label: "Debug",
    description: "Debug (D) — Diagnostic details and state transitions",
    activeClass: "bg-sky-500 text-white",
  },
  I: {
    label: "Info",
    description: "Info (I) — Normal lifecycle events and milestones",
    activeClass: "bg-emerald-500 text-white",
  },
  W: {
    label: "Warn",
    description: "Warning (W) — Unexpected event, app continues normally",
    activeClass: "bg-amber-500 text-white",
  },
  E: {
    label: "Error",
    description: "Error (E) — Operation failure or exception",
    activeClass: "bg-red-500 text-white",
  },
  F: {
    label: "Fatal",
    description: "Fatal (F) — Critical / assert-level crash condition",
    activeClass: "bg-rose-600 text-white",
  },
};

export function ShellLogsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const devices = useDevicesStore((s) => s.devices);
  const setActiveSerial = useDevicesStore((s) => s.setActiveSerial);

  const tab = useUiStore((s) => s.shellLogsTab);
  const setTab = useUiStore((s) => s.setShellLogsTab);
  const targetPackage = useUiStore((s) => s.targetPackage);
  const setTargetPackage = useUiStore((s) => s.setTargetPackage);
  const addToast = useUiStore((s) => s.addToast);

  // ---------------- Shell state (kept per device serial) ----------------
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

  // ---------------- Logcat & Crash Logs state ----------------
  const [apps, setApps] = useState<AppPackage[]>([]);
  const [includeSystem, setIncludeSystem] = useState(true);
  const [buffer, setBuffer] = useState<"all" | "main" | "crash" | "system" | "events">("all");
  const [crashesOnly, setCrashesOnly] = useState(false);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("ALL");
  const [minSeverityMode, setMinSeverityMode] = useState(false);
  const [search, setSearch] = useState("");
  const [excludedTerms, setExcludedTerms] = useState<string[]>([]);
  const [selectionMenu, setSelectionMenu] = useState<{
    text: string;
    top: number;
    left: number;
    placeBelow: boolean;
  } | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [logs, setLogs] = useState<LogcatEntry[]>([]);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const logListRef = useRef<HTMLDivElement | null>(null);
  const selectionMenuRef = useRef<HTMLDivElement | null>(null);
  const prevTargetPackageRef = useRef<string | null>(targetPackage);
  const streamingRef = useRef(streaming);
  streamingRef.current = streaming;

  const updateSelectionMenu = useCallback(() => {
    const selection = window.getSelection();
    const container = logListRef.current;
    if (!selection || selection.isCollapsed || !container) {
      setSelectionMenu(null);
      return;
    }

    const anchorNode = selection.anchorNode;
    const focusNode = selection.focusNode;
    if (
      !anchorNode ||
      !focusNode ||
      !container.contains(anchorNode) ||
      !container.contains(focusNode)
    ) {
      setSelectionMenu(null);
      return;
    }

    const text = selection.toString().split(/\r?\n/)[0].trim();
    if (!text) {
      setSelectionMenu(null);
      return;
    }

    if (selection.rangeCount === 0) {
      setSelectionMenu(null);
      return;
    }

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setSelectionMenu(null);
      return;
    }

    const placeBelow = rect.top < 56;
    const rawCenter = rect.left + rect.width / 2;
    const left = Math.min(Math.max(rawCenter, 120), window.innerWidth - 120);
    const top = placeBelow ? rect.bottom + 8 : rect.top - 8;

    setSelectionMenu({ text, top, left, placeBelow });
  }, []);

  useEffect(() => {
    if (tab !== "logcat") {
      setSelectionMenu(null);
      return;
    }

    const handleMouseDown = (e: MouseEvent) => {
      if (selectionMenuRef.current?.contains(e.target as Node)) return;
      setSelectionMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectionMenu(null);
      }
    };
    const handleResize = () => setSelectionMenu(null);

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [tab]);

  const handleFilterBySelection = useCallback((text: string) => {
    setSearch(text);
    setSelectionMenu(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const handleExcludeSelection = useCallback((text: string) => {
    setExcludedTerms((prev) =>
      prev.some((t) => t.toLowerCase() === text.toLowerCase()) ? prev : [...prev, text],
    );
    setSelectionMenu(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  useEffect(() => {
    if (prevTargetPackageRef.current === targetPackage) return;
    prevTargetPackageRef.current = targetPackage;
    setLogs([]);

    if (!streamingRef.current) return;

    let cancelled = false;
    void (async () => {
      await api.stopLogcatStream().catch(() => {});
      if (cancelled) return;
      setLogs([]);
      if (!activeSerial) {
        setStreaming(false);
        return;
      }
      try {
        await api.startLogcatStream({
          serial: activeSerial,
          packageName: targetPackage,
          buffer,
          search: null,
          crashesOnly: false,
        });
        if (!cancelled) {
          setStreaming(true);
        }
      } catch (err) {
        if (!cancelled) {
          setStreaming(false);
          addToast({
            kind: "error",
            title: "Failed to restart logcat",
            message: formatError(err),
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetPackage, activeSerial, buffer, addToast]);

  const loadApps = useCallback(async () => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    try {
      const list = await api.listApps(activeSerial, includeSystem);
      setApps(list);
    } catch {
      // ignore if offline
    }
  }, [activeSerial, includeSystem]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    api
      .onLogcatEvent((entry) => {
        if (cancelled) return;
        setLogs((prev) => {
          const next = [...prev, entry];
          return next.length > MAX_LOGCAT ? next.slice(next.length - MAX_LOGCAT) : next;
        });
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (autoScroll && tab === "logcat") {
      logEndRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [logs.length, autoScroll, tab]);

  const handleToggleStream = async () => {
    if (!activeSerial) return;
    if (streaming) {
      await api.stopLogcatStream().catch(() => {});
      setStreaming(false);
      return;
    }
    try {
      await api.startLogcatStream({
        serial: activeSerial,
        packageName: targetPackage,
        buffer,
        search: null,
        crashesOnly: false,
      });
      setStreaming(true);
      addToast({
        kind: "info",
        title: "Logcat streaming started",
        message: targetPackage
          ? `Filtering for ${targetPackage}`
          : `Buffer: ${buffer} on ${activeSerial}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to start logcat",
        message: formatError(err),
      });
    }
  };

  const handleLoadCrashBuffer = async () => {
    if (!activeSerial) return;
    try {
      const entries = await api.getCrashLogs(activeSerial, targetPackage);
      setLogs(entries);
      setCrashesOnly(true);
      addToast({
        kind: entries.length > 0 ? "warning" : "success",
        title:
          entries.length > 0
            ? `Loaded ${entries.length} crash log lines`
            : "No crashes found in crash buffer",
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to read crash buffer",
        message: formatError(err),
      });
    }
  };

  const handleClearDeviceLogcat = async () => {
    if (!activeSerial) return;
    try {
      await api.clearDeviceLogs(activeSerial);
      setLogs([]);
      addToast({ kind: "success", title: "Device logcat buffer cleared" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to clear logcat",
        message: formatError(err),
      });
    }
  };

  const handleExportLogs = () => {
    const content = filteredLogs
      .map(
        (l) =>
          `${l.timestamp} ${l.level}/${l.tag}(${l.pid ?? "?"}): ${l.message}`,
      )
      .join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logcat-${activeSerial ?? "device"}-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const crashCount = useMemo(() => logs.filter((l) => l.isCrash).length, [logs]);

  const levelCounts = useMemo(() => {
    const counts: Record<LevelFilter, number> = {
      ALL: logs.length,
      V: 0,
      D: 0,
      I: 0,
      W: 0,
      E: 0,
      F: 0,
    };
    for (const l of logs) {
      if (l.level in counts) {
        counts[l.level as LevelFilter] += 1;
      }
    }
    return counts;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const excludes = excludedTerms.map((t) => t.toLowerCase());
    return logs.filter((l) => {
      if (crashesOnly && !l.isCrash) return false;
      if (levelFilter !== "ALL") {
        if (minSeverityMode) {
          const entryRank = LEVEL_RANK[l.level] ?? 0;
          const filterRank = LEVEL_RANK[levelFilter] ?? 0;
          if (entryRank < filterRank) return false;
        } else if (l.level !== levelFilter) {
          return false;
        }
      }
      if (q) {
        const hit =
          l.tag.toLowerCase().includes(q) ||
          l.message.toLowerCase().includes(q) ||
          (l.pid ?? "").includes(q);
        if (!hit) return false;
      }
      if (excludes.length > 0) {
        const tagLower = l.tag.toLowerCase();
        const msgLower = l.message.toLowerCase();
        const pid = l.pid ?? "";
        if (excludes.some((t) => tagLower.includes(t) || msgLower.includes(t) || pid.includes(t))) {
          return false;
        }
      }
      return true;
    });
  }, [logs, crashesOnly, levelFilter, minSeverityMode, search, excludedTerms]);

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-4 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            <Terminal className="h-5 w-5 text-emerald-500" />
            Shell & Logcat
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Interactive per-device ADB shell, live logcat streaming, and crash log inspection.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setTab("shell")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "shell"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Shell
          </button>
          <button
            type="button"
            onClick={() => setTab("logcat")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "logcat"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            Logcat & Crashes
            {crashCount > 0 && (
              <span className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {crashCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Per-device quick tab strip */}
      {devices.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {devices.map((d) => {
            const active = d.serial === activeSerial;
            return (
              <button
                key={d.serial}
                type="button"
                onClick={() => setActiveSerial(d.serial)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    d.state === "device" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                <span>{d.model ?? d.serial}</span>
                <span className="font-mono text-[10px] opacity-70">{d.serial}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === "shell" ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {/* Quick commands & actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_COMMANDS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={!activeSerial || shellBusy}
                  onClick={() => void executeShell(q)}
                  className="rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-[10px] text-zinc-600 transition-colors hover:border-emerald-500/50 hover:text-emerald-600 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-emerald-400"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleOpenExternalShell()}
                disabled={!activeSerial}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open OS Terminal
              </button>
              <button
                type="button"
                onClick={() => void handleCopyShellOutput()}
                disabled={currentShellEntries.length === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                title="Copy output"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  activeSerial &&
                  setShellHistoryByDevice((prev) => ({ ...prev, [activeSerial]: [] }))
                }
                disabled={currentShellEntries.length === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:text-red-500 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                title="Clear shell output"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Terminal surface */}
          <div className="flex min-h-[380px] flex-1 flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 font-mono text-xs text-zinc-100 shadow-inner">
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2 text-[11px] text-zinc-400">
              <span>
                adb -s{" "}
                <span className="font-semibold text-emerald-400">
                  {activeSerial ?? "<no-device>"}
                </span>{" "}
                shell
              </span>
              <span>{currentShellEntries.length} commands</span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {currentShellEntries.length === 0 ? (
                <div className="text-zinc-500">
                  Connected to {activeSerial ?? "no device"}. Type a shell command below or click a quick command chip.
                </div>
              ) : (
                currentShellEntries.map((entry) => (
                  <div key={entry.id} className="space-y-1">
                    <div className="flex items-center gap-2 text-emerald-400">
                      <span className="select-none text-zinc-500">[{entry.timestamp}]</span>
                      <span className="select-none font-bold">$</span>
                      <span className="text-zinc-100">{entry.command}</span>
                    </div>
                    {entry.output && (
                      <pre className="whitespace-pre-wrap break-all pl-4 text-zinc-300">
                        {entry.output}
                      </pre>
                    )}
                    {entry.stderr && (
                      <pre className="whitespace-pre-wrap break-all pl-4 text-red-400">
                        {entry.stderr}
                      </pre>
                    )}
                  </div>
                ))
              )}
              <div ref={shellEndRef} />
            </div>

            {/* Prompt input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeShell();
              }}
              className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-900/60 px-3 py-2.5"
            >
              <span className="select-none text-emerald-400">
                {activeSerial ?? "device"}:/ $
              </span>
              <input
                type="text"
                value={cmdInput}
                onChange={(e) => setCmdInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    const next = Math.min(historyIdx + 1, cmdHistory.length - 1);
                    if (next >= 0) {
                      setHistoryIdx(next);
                      setCmdInput(cmdHistory[next]);
                    }
                  } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    const next = historyIdx - 1;
                    if (next >= 0) {
                      setHistoryIdx(next);
                      setCmdInput(cmdHistory[next]);
                    } else {
                      setHistoryIdx(-1);
                      setCmdInput("");
                    }
                  }
                }}
                disabled={!activeSerial || shellBusy}
                placeholder="Enter ADB shell command…"
                className="flex-1 bg-transparent text-xs text-zinc-100 outline-none placeholder:text-zinc-600"
                autoFocus
              />
              <button
                type="submit"
                disabled={!activeSerial || shellBusy || !cmdInput.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
              >
                <Send className="h-3 w-3" />
                Run
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {/* Logcat Controls */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
            <AppSelector
              apps={apps}
              value={targetPackage}
              onChange={setTargetPackage}
              disabled={!activeSerial}
              allLabel="All Apps"
              className="min-w-[180px] max-w-[260px] flex-1"
            />

            <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-zinc-500">
              <input
                type="checkbox"
                checked={includeSystem}
                onChange={(e) => setIncludeSystem(e.target.checked)}
                className="rounded border-zinc-300 text-emerald-500"
              />
              Sys
            </label>

            <select
              value={buffer}
              onChange={(e) =>
                setBuffer(e.target.value as "all" | "main" | "crash" | "system" | "events")
              }
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <option value="all">Buffer: All</option>
              <option value="main">Main</option>
              <option value="crash">Crash</option>
              <option value="system">System</option>
              <option value="events">Events</option>
            </select>

            <button
              type="button"
              onClick={() => void handleToggleStream()}
              disabled={!activeSerial}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 ${
                streaming ? "bg-red-500 hover:bg-red-600" : "bg-emerald-500 hover:bg-emerald-600"
              }`}
            >
              {streaming ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {streaming ? "Stop" : "Start"}
            </button>

            <button
              type="button"
              onClick={() => void handleLoadCrashBuffer()}
              disabled={!activeSerial}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-950/70"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Load Crash Log
            </button>

            <button
              type="button"
              onClick={() => void handleClearDeviceLogcat()}
              disabled={!activeSerial}
              title="Clear device logcat buffer"
              className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-red-500 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleExportLogs}
              disabled={filteredLogs.length === 0}
              title="Export visible logs"
              className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tag, message, or PID…"
                className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-7 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  title="Clear search filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
              {(["ALL", "V", "D", "I", "W", "E", "F"] as const).map((lvl) => {
                const meta = LEVEL_META[lvl];
                const count = levelCounts[lvl];
                const active = levelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    title={meta.description}
                    onClick={() => setLevelFilter(lvl)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                      active
                        ? meta.activeClass
                        : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <span>{meta.label}</span>
                    {lvl !== "ALL" && count > 0 && (
                      <span
                        className={`rounded px-1 text-[9px] tabular-nums ${
                          active
                            ? "bg-black/20 text-white"
                            : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMinSeverityMode((v) => !v)}
                disabled={levelFilter === "ALL"}
                title={
                  minSeverityMode
                    ? "Minimum severity mode (≥): shows selected level and higher. Click for exact level only."
                    : "Exact level mode (=): shows only the selected level. Click for selected level and higher (≥)."
                }
                className={`ml-0.5 rounded border px-1.5 py-1 font-mono text-[10px] font-semibold transition-colors disabled:opacity-35 ${
                  minSeverityMode
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {minSeverityMode ? "≥" : "="}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCrashesOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                crashesOnly
                  ? "border-red-500/50 bg-red-500/15 text-red-700 dark:text-red-400"
                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Crashes Only ({crashCount})
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-zinc-500">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded border-zinc-300 text-emerald-500"
              />
              Auto-scroll
            </label>
          </div>

          {/* Excluded Terms */}
          {excludedTerms.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-zinc-500 dark:text-zinc-400">Excluded:</span>
              {excludedTerms.map((term) => (
                <span
                  key={term}
                  className="inline-flex max-w-[240px] items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] text-red-700 dark:text-red-300"
                >
                  <span className="truncate" title={term}>
                    {term}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setExcludedTerms((prev) => prev.filter((t) => t !== term))
                    }
                    title={`Remove exclude filter "${term}"`}
                    className="shrink-0 rounded p-0.5 hover:bg-red-500/20"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => setExcludedTerms([])}
                className="text-[10px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Logcat Output */}
          <div className="flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2 text-[10px] text-zinc-400">
              <span>
                Showing {filteredLogs.length} / {logs.length} lines
                {targetPackage ? ` • App: ${targetPackage}` : ""}
              </span>
              <span className={streaming ? "text-emerald-400" : "text-zinc-500"}>
                {streaming ? "● LIVE" : "○ IDLE"}
              </span>
            </div>
            <div
              ref={logListRef}
              onMouseUp={updateSelectionMenu}
              onKeyUp={updateSelectionMenu}
              onScroll={() => {
                if (selectionMenu) setSelectionMenu(null);
              }}
              className="flex-1 overflow-y-auto"
            >
              {filteredLogs.length === 0 ? (
                <div className="p-6 text-center font-sans text-xs text-zinc-500">
                  No log entries yet. Click <strong className="text-zinc-300">Start</strong> to stream live logcat or{" "}
                  <strong className="text-red-400">Load Crash Log</strong> to inspect crashes.
                </div>
              ) : (
                <div className="divide-y divide-zinc-900">
                  {filteredLogs.map((l) => (
                    <div
                      key={l.id}
                      className={`flex items-start gap-2 px-3 py-1 hover:bg-zinc-900/70 ${
                        l.isCrash ? "border-l-2 border-red-500 bg-red-950/25" : ""
                      }`}
                    >
                      <span className="shrink-0 text-zinc-500">{l.timestamp}</span>
                      <span
                        title={
                          LEVEL_META[l.level as LevelFilter]?.description ??
                          `Log level: ${l.level}`
                        }
                        className={`w-14 shrink-0 rounded px-1.5 py-0.5 text-center text-[9px] font-bold ${
                          LEVEL_BADGE[l.level] ?? LEVEL_BADGE.D
                        }`}
                      >
                        {LEVEL_META[l.level as LevelFilter]?.label.toUpperCase() ?? l.level}
                      </span>
                      {l.isCrash && (
                        <span className="shrink-0 rounded bg-red-600 px-1 py-0.5 text-[9px] font-bold text-white">
                          CRASH
                        </span>
                      )}
                      <span className="w-36 shrink-0 truncate text-sky-400" title={l.tag}>
                        {l.tag}
                      </span>
                      <span
                        className={`min-w-0 flex-1 whitespace-pre-wrap break-all ${
                          l.isCrash
                            ? "text-red-200"
                            : l.level === "E" || l.level === "F"
                              ? "text-red-300"
                              : l.level === "W"
                                ? "text-amber-300"
                                : "text-zinc-300"
                        }`}
                      >
                        {l.message}
                      </span>
                    </div>
                  ))}
                  <div ref={logEndRef} />
                </div>
              )}
            </div>
          </div>

          {selectionMenu && (
            <div
              ref={selectionMenuRef}
              style={{ top: selectionMenu.top, left: selectionMenu.left }}
              className={`fixed z-50 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 p-1 shadow-xl ${
                selectionMenu.placeBelow ? "" : "-translate-y-full"
              }`}
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleFilterBySelection(selectionMenu.text)}
                title={`Filter logs containing "${selectionMenu.text}"`}
                className="inline-flex max-w-[200px] items-center gap-1.5 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-600"
              >
                <Filter className="h-3 w-3 shrink-0" />
                <span className="truncate">Filter</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleExcludeSelection(selectionMenu.text)}
                title={`Exclude logs containing "${selectionMenu.text}"`}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:border-red-500/60 hover:bg-red-500/20 hover:text-red-300"
              >
                <FilterX className="h-3 w-3 shrink-0" />
                Exclude
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
