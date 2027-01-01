import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../lib/tauri";
import type { AppPackage, LogcatEntry } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import {
  LEVEL_RANK,
  MAX_LOGCAT,
  type LevelFilter,
  type LogcatBuffer,
  type SelectionMenuState,
} from "./constants";

interface UseLogcatOptions {
  activeSerial: string | null;
  tab: "shell" | "logcat";
  targetPackage: string | null;
}

export function useLogcat({ activeSerial, tab, targetPackage }: UseLogcatOptions) {
  const addToast = useUiStore((s) => s.addToast);

  const [apps, setApps] = useState<AppPackage[]>([]);
  const [includeSystem, setIncludeSystem] = useState(true);
  const [buffer, setBuffer] = useState<LogcatBuffer>("all");
  const [crashesOnly, setCrashesOnly] = useState(false);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("ALL");
  const [minSeverityMode, setMinSeverityMode] = useState(false);
  const [search, setSearch] = useState("");
  const [excludedTerms, setExcludedTerms] = useState<string[]>([]);
  const [selectionMenu, setSelectionMenu] = useState<SelectionMenuState | null>(null);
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

  return {
    apps,
    includeSystem,
    setIncludeSystem,
    buffer,
    setBuffer,
    crashesOnly,
    setCrashesOnly,
    levelFilter,
    setLevelFilter,
    minSeverityMode,
    setMinSeverityMode,
    search,
    setSearch,
    excludedTerms,
    setExcludedTerms,
    selectionMenu,
    setSelectionMenu,
    streaming,
    autoScroll,
    setAutoScroll,
    logs,
    filteredLogs,
    crashCount,
    levelCounts,
    logEndRef,
    logListRef,
    selectionMenuRef,
    updateSelectionMenu,
    handleFilterBySelection,
    handleExcludeSelection,
    handleToggleStream,
    handleLoadCrashBuffer,
    handleClearDeviceLogcat,
    handleExportLogs,
  };
}

export type LogcatState = ReturnType<typeof useLogcat>;
