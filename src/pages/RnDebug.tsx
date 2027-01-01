import { useCallback, useEffect, useMemo, useState } from "react";
import { ConsoleLogsPanel } from "../components/rn-debug/ConsoleLogsPanel";
import {
  MAX_LOGS,
  MAX_NETWORK,
  type DebugTab,
  type LogLevelFilter,
} from "../components/rn-debug/constants";
import { NetworkInspectorPanel } from "../components/rn-debug/NetworkInspectorPanel";
import { RnDebugHeader } from "../components/rn-debug/RnDebugHeader";
import { api } from "../lib/tauri";
import type { MetroStatus, RnLogEntry, RnNetworkEntry } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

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
      <RnDebugHeader
        activeSerial={activeSerial}
        portInput={portInput}
        onPortInputChange={setPortInput}
        port={port}
        metroStatus={metroStatus}
        probing={probing}
        onProbeMetro={() => void probeMetro()}
        onReversePort={() => void handleReversePort()}
        onReloadApp={() => void handleReloadApp()}
        onDevMenu={() => void handleDevMenu()}
        filterTag={filterTag}
        onFilterTagChange={setFilterTag}
        capturing={capturing}
        onStartCapture={() => void handleStartCapture()}
        onStopCapture={() => void handleStopCapture()}
        onClearLogs={() => void handleClearLogs()}
        onExportJson={handleExportJson}
        hasData={logs.length > 0 || network.length > 0}
        subTab={subTab}
        onSubTabChange={setSubTab}
        logCount={filteredLogs.length}
        networkCount={filteredNetwork.length}
      />

      {subTab === "console" && (
        <ConsoleLogsPanel
          logs={filteredLogs}
          levelFilter={levelFilter}
          onLevelFilterChange={setLevelFilter}
          levelCounts={levelCounts}
          logSearch={logSearch}
          onLogSearchChange={setLogSearch}
          capturing={capturing}
        />
      )}

      {subTab === "network" && (
        <NetworkInspectorPanel
          entries={filteredNetwork}
          networkSearch={networkSearch}
          onNetworkSearchChange={setNetworkSearch}
          expandedNetworkId={expandedNetworkId}
          onToggleExpand={(id) =>
            setExpandedNetworkId(expandedNetworkId === id ? null : id)
          }
        />
      )}
    </div>
  );
}
