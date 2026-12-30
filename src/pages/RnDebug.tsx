import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Download,
  Globe,
  Link2,
  Menu,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { MetroStatus, RnLogEntry, RnNetworkEntry } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type DebugTab = "console" | "network";
type LogLevelFilter = "ALL" | "I" | "W" | "E";

const MAX_LOGS = 2000;
const MAX_NETWORK = 500;

const LEVEL_STYLES: Record<string, string> = {
  V: "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  D: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  I: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  W: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  E: "bg-red-500/15 text-red-700 dark:text-red-400",
  F: "bg-rose-600/20 text-rose-700 dark:text-rose-400",
};

const LEVEL_META: Record<
  string,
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
    activeClass: "bg-zinc-600 text-white",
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
    description: "Error / Fatal (E/F) — Operation failure, exception, or crash",
    activeClass: "bg-red-500 text-white",
  },
  F: {
    label: "Fatal",
    description: "Fatal (F) — Critical / assert-level crash condition",
    activeClass: "bg-rose-600 text-white",
  },
};

const ROW_TEXT_COLOR: Record<string, string> = {
  W: "text-amber-800 dark:text-amber-300",
  E: "text-red-700 dark:text-red-300",
  F: "text-rose-800 dark:text-rose-300",
};

function methodBadgeClass(method: string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
    case "POST":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-400";
    case "PUT":
    case "PATCH":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
    case "DELETE":
      return "bg-red-500/15 text-red-700 dark:text-red-400";
    default:
      return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
  }
}

function statusBadgeClass(status: number | null): string {
  if (status === null) {
    return "bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400";
  }
  if (status >= 200 && status < 300) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  }
  if (status >= 300 && status < 400) {
    return "bg-sky-500/15 text-sky-700 dark:text-sky-400";
  }
  if (status >= 400 && status < 500) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  }
  return "bg-red-500/15 text-red-700 dark:text-red-400";
}

export function RnDebugPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [portInput, setPortInput] = useState("8081");
  const [metroStatus, setMetroStatus] = useState<MetroStatus | null>(null);
  const [probing, setProbing] = useState(false);

  const [filterTag, setFilterTag] = useState("");
  const [capturing, setCapturing] = useState(false);

  const [subTab, setSubTab] = useState<DebugTab>("console");
  const [levelFilter, setLevelFilter] = useState<LogLevelFilter>("ALL");
  const [logSearch, setLogSearch] = useState("");
  const [networkSearch, setNetworkSearch] = useState("");
  const [expandedNetworkId, setExpandedNetworkId] = useState<string | null>(null);

  const [logs, setLogs] = useState<RnLogEntry[]>([]);
  const [network, setNetwork] = useState<RnNetworkEntry[]>([]);

  const port = useMemo(() => {
    const parsed = Number.parseInt(portInput, 10);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 8081;
  }, [portInput]);

  const probeMetro = useCallback(async () => {
    setProbing(true);
    try {
      const status = await api.probeMetroStatus(port);
      setMetroStatus(status);
    } catch (err) {
      setMetroStatus({
        port,
        running: false,
        message: formatError(err),
      });
    } finally {
      setProbing(false);
    }
  }, [port]);

  useEffect(() => {
    void probeMetro();
    const timer = window.setInterval(() => {
      void probeMetro();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [probeMetro]);

  useEffect(() => {
    let cancelled = false;
    let unlistenLog: (() => void) | undefined;
    let unlistenNet: (() => void) | undefined;

    const subscribe = async () => {
      try {
        const ul = await api.onRnLogEvent((entry) => {
          if (cancelled) return;
          setLogs((prev) => {
            const next = [...prev, entry];
            return next.length > MAX_LOGS ? next.slice(next.length - MAX_LOGS) : next;
          });
        });
        if (cancelled) {
          ul();
        } else {
          unlistenLog = ul;
        }
      } catch {
        // ignore if event bridge unavailable
      }

      try {
        const un = await api.onRnNetworkEvent((entry) => {
          if (cancelled) return;
          setNetwork((prev) => {
            const next = [entry, ...prev];
            return next.length > MAX_NETWORK ? next.slice(0, MAX_NETWORK) : next;
          });
        });
        if (cancelled) {
          un();
        } else {
          unlistenNet = un;
        }
      } catch {
        // ignore if event bridge unavailable
      }
    };

    void subscribe();

    return () => {
      cancelled = true;
      unlistenLog?.();
      unlistenNet?.();
    };
  }, []);

  const handleReversePort = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device selected" });
      return;
    }
    try {
      const res = await api.setupMetroReverse(activeSerial, port);
      if (res.success) {
        addToast({
          kind: "success",
          title: `Reversed tcp:${port}`,
          message: res.message || `adb reverse tcp:${port} tcp:${port} on ${activeSerial}`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Reverse port failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Reverse port failed",
        message: formatError(err),
      });
    }
  };

  const handleReloadApp = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device selected" });
      return;
    }
    try {
      const res = await api.runShellCommand(
        activeSerial,
        "input keyevent 46 && input keyevent 46",
      );
      if (res.success) {
        addToast({
          kind: "success",
          title: "Reload signal sent",
          message: "Sent double-R (keyevent 46) to device.",
        });
      } else {
        addToast({
          kind: "warning",
          title: "Reload command notice",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to reload app",
        message: formatError(err),
      });
    }
  };

  const handleDevMenu = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device selected" });
      return;
    }
    try {
      const res = await api.sendKeyevent(activeSerial, 82);
      if (res.success) {
        addToast({
          kind: "info",
          title: "Dev Menu triggered",
          message: "Sent keyevent 82 (KEYCODE_MENU).",
        });
      } else {
        addToast({
          kind: "error",
          title: "Dev Menu failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Dev Menu failed",
        message: formatError(err),
      });
    }
  };

  const handleStartCapture = async () => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device selected" });
      return;
    }
    try {
      await api.startRnLogCapture(
        activeSerial,
        filterTag.trim() ? filterTag.trim() : undefined,
      );
      setCapturing(true);
      addToast({
        kind: "success",
        title: "Log capture started",
        message: filterTag.trim()
          ? `Filtering by "${filterTag.trim()}" on ${activeSerial}`
          : `Streaming logs from ${activeSerial}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to start capture",
        message: formatError(err),
      });
    }
  };

  const handleStopCapture = async () => {
    try {
      await api.stopRnLogCapture();
      setCapturing(false);
      addToast({ kind: "info", title: "Log capture stopped" }, 2000);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to stop capture",
        message: formatError(err),
      });
    }
  };

  const handleClearLogs = async () => {
    setLogs([]);
    setNetwork([]);
    setExpandedNetworkId(null);
    if (activeSerial) {
      try {
        await api.clearDeviceLogs(activeSerial);
        addToast({ kind: "info", title: "Device and UI logs cleared" }, 2000);
      } catch (err) {
        addToast({
          kind: "warning",
          title: "UI cleared (device logcat failed)",
          message: formatError(err),
        });
      }
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      serial: activeSerial,
      metroPort: port,
      logs,
      network,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rn-debug-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast({ kind: "success", title: "Exported debug JSON" }, 2200);
  };

  const levelCounts = useMemo(() => {
    const counts: Record<LogLevelFilter, number> = {
      ALL: logs.length,
      I: 0,
      W: 0,
      E: 0,
    };
    for (const entry of logs) {
      const lvl = entry.level.toUpperCase();
      if (lvl === "I") counts.I += 1;
      else if (lvl === "W") counts.W += 1;
      else if (lvl === "E" || lvl === "F") counts.E += 1;
    }
    return counts;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (levelFilter !== "ALL") {
        const lvl = entry.level.toUpperCase();
        if (levelFilter === "I" && lvl !== "I") return false;
        if (levelFilter === "W" && lvl !== "W") return false;
        if (levelFilter === "E" && lvl !== "E" && lvl !== "F") return false;
      }
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.tag.toLowerCase().includes(q) ||
        entry.level.toLowerCase().includes(q)
      );
    });
  }, [logs, levelFilter, logSearch]);

  const filteredNetwork = useMemo(() => {
    const q = networkSearch.trim().toLowerCase();
    if (!q) return network;
    return network.filter(
      (entry) =>
        entry.url.toLowerCase().includes(q) ||
        entry.method.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q),
    );
  }, [network, networkSearch]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            React Native &amp; Metro Debug
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSerial
              ? `Debugging on ${activeSerial}`
              : "Select an active device to stream RN logs and trigger Metro actions."}
          </p>
        </div>

        {/* Metro Status Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Port
            </span>
            <input
              type="number"
              min={1}
              max={65535}
              value={portInput}
              onChange={(e) => setPortInput(e.target.value)}
              className="w-16 bg-transparent font-mono text-xs font-semibold text-zinc-900 outline-none dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => void probeMetro()}
              title="Re-check Metro status"
              className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <RefreshCw className={`h-3 w-3 ${probing ? "animate-spin" : ""}`} />
            </button>
          </div>

          <span
            title={metroStatus?.message}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              metroStatus?.running
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                metroStatus?.running ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
              }`}
            />
            {metroStatus?.running ? `Metro :${port} Live` : `Metro :${port} Offline`}
          </span>
        </div>
      </div>

      {/* Quick Actions & Capture Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70 lg:grid-cols-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeSerial}
            onClick={() => void handleReversePort()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
          >
            <Link2 className="h-3.5 w-3.5" />
            Reverse Port
          </button>

          <button
            type="button"
            disabled={!activeSerial}
            onClick={() => void handleReloadApp()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Reload App
          </button>

          <button
            type="button"
            disabled={!activeSerial}
            onClick={() => void handleDevMenu()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Menu className="h-3.5 w-3.5" />
            Dev Menu
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <input
            type="text"
            value={filterTag}
            onChange={(e) => setFilterTag(e.target.value)}
            placeholder="Tag / filter (optional)"
            className="min-w-[140px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 lg:max-w-[180px]"
          />

          {capturing ? (
            <button
              type="button"
              onClick={() => void handleStopCapture()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-red-600"
            >
              <Square className="h-3.5 w-3.5" />
              Stop Capture
            </button>
          ) : (
            <button
              type="button"
              disabled={!activeSerial}
              onClick={() => void handleStartCapture()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Start Capture
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleClearLogs()}
            title="Clear device logcat and UI entries"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>

          <button
            type="button"
            disabled={logs.length === 0 && network.length === 0}
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setSubTab("console")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
              subTab === "console"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Console Logs
            <span className="rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
              {filteredLogs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("network")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
              subTab === "network"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Network Inspector
            <span className="rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
              {filteredNetwork.length}
            </span>
          </button>
        </div>

        {capturing && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            <Activity className="h-3.5 w-3.5 animate-pulse" />
            Capturing live stream…
          </span>
        )}
      </div>

      {/* Console Logs View */}
      {subTab === "console" && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-1">
              {(["ALL", "I", "W", "E"] as LogLevelFilter[]).map((lvl) => {
                const meta = LEVEL_META[lvl];
                const count = levelCounts[lvl];
                const active = levelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    title={meta.description}
                    onClick={() => setLevelFilter(lvl)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? meta.activeClass
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                    }`}
                  >
                    <span>{meta.label}</span>
                    {lvl !== "ALL" && count > 0 && (
                      <span
                        className={`rounded px-1 text-[9px] tabular-nums ${
                          active
                            ? "bg-black/20 text-white"
                            : "bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search logs or tag…"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Terminal className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                {capturing
                  ? "Waiting for log entries…"
                  : "Click Start Capture to stream React Native / logcat console output."}
              </p>
            </div>
          ) : (
            <div className="max-h-[460px] divide-y divide-zinc-100 overflow-y-auto font-mono text-[11px] dark:divide-zinc-800/70">
              {filteredLogs.map((entry) => {
                const lvl = entry.level.toUpperCase();
                return (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-2 px-3 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 ${
                      ROW_TEXT_COLOR[lvl] ?? "text-zinc-800 dark:text-zinc-200"
                    }`}
                  >
                    <span className="shrink-0 text-zinc-400 dark:text-zinc-500">
                      {entry.timestamp}
                    </span>
                    <span
                      title={LEVEL_META[lvl]?.description ?? `Log level: ${lvl}`}
                      className={`w-14 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-bold leading-none ${
                        LEVEL_STYLES[lvl] ?? LEVEL_STYLES.V
                      }`}
                    >
                      {LEVEL_META[lvl]?.label.toUpperCase() ?? lvl}
                    </span>
                    <span className="shrink-0 max-w-[140px] truncate font-semibold text-zinc-600 dark:text-zinc-300">
                      {entry.tag}
                    </span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                      {entry.message}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Network Inspector View */}
      {subTab === "network" && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={networkSearch}
                onChange={(e) => setNetworkSearch(e.target.value)}
                placeholder="Filter URL, method, or source…"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          {filteredNetwork.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Globe className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                No HTTP requests captured yet.
              </p>
            </div>
          ) : (
            <div className="max-h-[460px] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/70">
              {filteredNetwork.map((req) => {
                const expanded = expandedNetworkId === req.id;
                return (
                  <div key={req.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedNetworkId(expanded ? null : req.id)
                      }
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      {expanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      )}
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${methodBadgeClass(
                          req.method,
                        )}`}
                      >
                        {req.method}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                          req.status,
                        )}`}
                      >
                        {req.status ?? "—"}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                        {req.url}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                        {req.durationMs !== null ? `${req.durationMs} ms` : "—"}
                      </span>
                    </button>

                    {expanded && (
                      <div className="border-t border-zinc-100 bg-zinc-50/80 px-9 py-3 text-[11px] dark:border-zinc-800/70 dark:bg-zinc-950/60">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div>
                            <span className="text-zinc-400">Timestamp</span>
                            <p className="font-mono text-zinc-700 dark:text-zinc-300">
                              {req.timestamp}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-400">Source</span>
                            <p className="font-mono text-zinc-700 dark:text-zinc-300">
                              {req.source}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-400">Duration</span>
                            <p className="font-mono text-zinc-700 dark:text-zinc-300">
                              {req.durationMs !== null ? `${req.durationMs} ms` : "—"}
                            </p>
                          </div>
                        </div>
                        <div className="mt-2">
                          <span className="text-zinc-400">URL</span>
                          <p className="break-all font-mono text-zinc-800 dark:text-zinc-200">
                            {req.url}
                          </p>
                        </div>
                        {req.detail && (
                          <div className="mt-2">
                            <span className="text-zinc-400">Detail</span>
                            <pre className="mt-1 max-h-48 overflow-auto rounded-lg border border-zinc-200 bg-white p-2 font-mono text-[10px] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                              {req.detail}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
