import { useCallback, useEffect, useMemo, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileKey2,
  Info,
  Loader2,
  Lock,
  Play,
  Radio,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Unlock,
  Wifi,
  X,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type {
  AppPackage,
  ExternalProxyTools,
  ProxyCaptureEntry,
  ProxyStatus,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

const NETWORK_SECURITY_CONFIG_SNIPPET = `<!-- res/xml/network_security_config.xml (debug builds only) -->
<network-security-config>
  <debug-overrides>
    <trust-anchors>
      <certificates src="user" />
      <certificates src="system" />
    </trust-anchors>
  </debug-overrides>
</network-security-config>`;

type ProtocolFilter = "all" | "http" | "https";
type QuickFilter = "all" | "GET" | "POST" | "CONNECT" | "2xx" | "err";
type DetailTab = "overview" | "request" | "response";
type CaptureEngine = "builtin" | "mitmproxy";

const DEFAULT_PORTS: Record<CaptureEngine, number> = {
  builtin: 8899,
  mitmproxy: 8080,
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function statusBadgeClass(status: number | null, error: string | null): string {
  if (error || (status !== null && status >= 400)) {
    return "bg-rose-500/15 text-rose-700 dark:text-rose-400";
  }
  if (status !== null && status >= 300) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  }
  if (status !== null && status >= 200) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  }
  return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

function prettyBody(raw: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
}

export function NetworkCapturePage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const devices = useDevicesStore((s) => s.devices);
  const targetPackage = useUiStore((s) => s.targetPackage);
  const setTargetPackage = useUiStore((s) => s.setTargetPackage);
  const addToast = useUiStore((s) => s.addToast);

  const activeDevice = devices.find((d) => d.serial === activeSerial) ?? null;
  const isEmulator = activeDevice?.transport === "emulator" || Boolean(activeSerial?.startsWith("emulator-"));

  const [apps, setApps] = useState<AppPackage[]>([]);
  const [includeSystem, setIncludeSystem] = useState(true);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appActionBusy, setAppActionBusy] = useState(false);

  const [status, setStatus] = useState<ProxyStatus | null>(null);
  const [extTools, setExtTools] = useState<ExternalProxyTools | null>(null);
  const [engine, setEngine] = useState<CaptureEngine>("builtin");
  const [portInput, setPortInput] = useState(String(DEFAULT_PORTS.builtin));
  const [busy, setBusy] = useState(false);
  const [certBusy, setCertBusy] = useState(false);
  const [deviceProxyBusy, setDeviceProxyBusy] = useState(false);
  const [deviceProxy, setDeviceProxy] = useState<string | null>(null);

  const [entries, setEntries] = useState<ProxyCaptureEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");

  const [search, setSearch] = useState("");
  const [protocolFilter, setProtocolFilter] = useState<ProtocolFilter>("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [showGuide, setShowGuide] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const loadApps = useCallback(async () => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    setLoadingApps(true);
    try {
      const list = await api.listApps(activeSerial, includeSystem);
      setApps(list);
    } catch {
      // silent if offline
    } finally {
      setLoadingApps(false);
    }
  }, [activeSerial, includeSystem]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  const handleLaunchTargetApp = async () => {
    if (!activeSerial || !targetPackage) return;
    setAppActionBusy(true);
    try {
      const res = await api.launchAppPackage(activeSerial, targetPackage);
      if (res.success) {
        addToast({
          kind: "success",
          title: "App launched",
          message: `Opened ${targetPackage}.`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to launch app",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to launch app",
        message: formatError(err),
      });
    } finally {
      setAppActionBusy(false);
    }
  };

  const handleForceStopTargetApp = async () => {
    if (!activeSerial || !targetPackage) return;
    setAppActionBusy(true);
    try {
      const res = await api.forceStopApp(activeSerial, targetPackage);
      if (res.success) {
        addToast({
          kind: "info",
          title: "App stopped",
          message: `Force-stopped ${targetPackage}.`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to stop app",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to stop app",
        message: formatError(err),
      });
    } finally {
      setAppActionBusy(false);
    }
  };

  const refreshState = useCallback(async () => {
    try {
      const [st, list, tools] = await Promise.all([
        api.getProxyStatus(),
        api.getProxyEntries(),
        api.detectExternalProxyTools(),
      ]);
      setStatus(st);
      setExtTools(tools);
      if (st.running) {
        setEngine("builtin");
        setPortInput(String(st.port));
      } else if (tools.mitmproxyRunning) {
        setEngine("mitmproxy");
        setPortInput(String(tools.mitmproxyPort ?? DEFAULT_PORTS.mitmproxy));
      }
      setEntries(list);
    } catch {
      // ignore initial errors outside Tauri
    }
  }, []);

  const refreshDeviceProxy = useCallback(async () => {
    if (!activeSerial) {
      setDeviceProxy(null);
      return;
    }
    try {
      const net = await api.getNetworkState(activeSerial);
      setDeviceProxy(net.httpProxy);
    } catch {
      setDeviceProxy(null);
    }
  }, [activeSerial]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  useEffect(() => {
    void refreshDeviceProxy();
  }, [refreshDeviceProxy]);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const subscribe = async () => {
      try {
        const fn = await api.onProxyEntryEvent((entry) => {
          if (cancelled) return;
          setEntries((prev) => {
            const idx = prev.findIndex((item) => item.id === entry.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = entry;
              return copy;
            }
            const next = [...prev, entry];
            return next.length > 1000 ? next.slice(next.length - 1000) : next;
          });
        });
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      } catch {
        // ignore if event bridge unavailable
      }
    };

    void subscribe();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const activeEngine: CaptureEngine | null = status?.running
    ? "builtin"
    : extTools?.mitmproxyRunning
      ? "mitmproxy"
      : null;
  const isCapturing = activeEngine !== null;

  const parsedPort = Number.parseInt(portInput, 10);
  const validPort = Number.isInteger(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535;
  const activePort = status?.running
    ? status.port
    : extTools?.mitmproxyRunning
      ? (extTools.mitmproxyPort ?? DEFAULT_PORTS.mitmproxy)
      : validPort
        ? parsedPort
        : DEFAULT_PORTS[engine];
  const recommendedTarget = isEmulator
    ? `10.0.2.2:${activePort}`
    : `${status?.lanIp ?? "127.0.0.1"}:${activePort}`;

  const handleSelectEngine = (next: CaptureEngine) => {
    if (isCapturing || next === engine) return;
    setEngine(next);
    setPortInput(String(DEFAULT_PORTS[next]));
  };

  const stopActiveCapture = async () => {
    if (status?.running) {
      await api.stopProxyServer();
      setStatus((prev) => (prev ? { ...prev, running: false, startedAt: null } : prev));
    }
    if (extTools?.mitmproxyRunning) {
      await api.stopMitmproxyCapture();
      setExtTools((prev) =>
        prev ? { ...prev, mitmproxyRunning: false, mitmproxyPort: null } : prev,
      );
    }
  };

  const handleToggleServer = async () => {
    setBusy(true);
    try {
      if (isCapturing) {
        await stopActiveCapture();
        if (activeSerial && deviceProxy) {
          try {
            await api.setHttpProxy(activeSerial, null);
            setDeviceProxy(null);
          } catch {
            // ignore if device disconnected
          }
        }
        addToast({
          kind: "info",
          title: "Proxy stopped",
          message: activeSerial
            ? "Stopped capture proxy and cleared the device HTTP proxy."
            : "Capture proxy has been stopped.",
        });
      } else {
        if (!validPort) {
          addToast({
            kind: "warning",
            title: "Invalid port",
            message: "Choose a port between 1024 and 65535.",
          });
          return;
        }
        const target = isEmulator
          ? `10.0.2.2:${parsedPort}`
          : `${status?.lanIp ?? "127.0.0.1"}:${parsedPort}`;

        if (engine === "mitmproxy") {
          const tools = await api.startMitmproxyCapture(parsedPort);
          setExtTools(tools);
        } else {
          const st = await api.startProxyServer(parsedPort);
          setStatus(st);
        }

        let routedMsg = "";
        if (activeSerial) {
          try {
            const res = await api.setHttpProxy(activeSerial, target);
            if (res.success) {
              setDeviceProxy(target);
              routedMsg = ` Device proxy set to ${target}.`;
            }
          } catch {
            // leave user able to apply manually
          }
        }

        addToast({
          kind: "success",
          title: engine === "mitmproxy" ? "mitmproxy running" : "Proxy running",
          message: `Listening on :${parsedPort}.${routedMsg}`,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Proxy error",
        message: formatError(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDeviceProxy = async (target: string, reverseFirst = false) => {
    if (!activeSerial) {
      addToast({
        kind: "warning",
        title: "No active device",
        message: "Select an Android device first.",
      });
      return;
    }
    setDeviceProxyBusy(true);
    try {
      if (reverseFirst) {
        await api.setupMetroReverse(activeSerial, activePort);
      }
      const res = await api.setHttpProxy(activeSerial, target);
      if (res.success) {
        setDeviceProxy(target);
        addToast({
          kind: "success",
          title: "Device proxy set",
          message: reverseFirst
            ? `Mapped adb reverse tcp:${activePort} and set proxy to ${target}.`
            : `Set ${activeSerial} HTTP proxy to ${target}.`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to set proxy",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set proxy",
        message: formatError(err),
      });
    } finally {
      setDeviceProxyBusy(false);
    }
  };

  const handleClearDeviceProxy = async () => {
    if (!activeSerial) return;
    setDeviceProxyBusy(true);
    try {
      await api.setHttpProxy(activeSerial, null);
      setDeviceProxy(null);
      addToast({
        kind: "info",
        title: "Device proxy cleared",
        message: `Removed global HTTP proxy from ${activeSerial}.`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to clear proxy",
        message: formatError(err),
      });
    } finally {
      setDeviceProxyBusy(false);
    }
  };

  const handleClearEntries = async () => {
    try {
      await api.clearProxyEntries();
      setEntries([]);
      setSelectedId(null);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to clear capture",
        message: formatError(err),
      });
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredEntries, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `duk-capture-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(NETWORK_SECURITY_CONFIG_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const presetTarget = (port: number) =>
    isEmulator ? `10.0.2.2:${port}` : `${status?.lanIp ?? "127.0.0.1"}:${port}`;

  const handleUseExternalPreset = async (port: number) => {
    if (!activeSerial) {
      addToast({
        kind: "warning",
        title: "No active device",
        message: "Select an Android device first.",
      });
      return;
    }
    setDeviceProxyBusy(true);
    try {
      if (isCapturing) {
        await stopActiveCapture();
      }
      const target = presetTarget(port);
      const res = await api.setHttpProxy(activeSerial, target);
      if (res.success) {
        setDeviceProxy(target);
        addToast({
          kind: "success",
          title: "External proxy active",
          message: `Set ${activeSerial} HTTP proxy to ${target}.`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to set proxy",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to set proxy",
        message: formatError(err),
      });
    } finally {
      setDeviceProxyBusy(false);
    }
  };

  const handlePushCaCert = async (defaultPath?: string | null) => {
    if (!activeSerial) {
      addToast({
        kind: "warning",
        title: "No active device",
        message: "Select an Android device before pushing a certificate.",
      });
      return;
    }

    let certPath = defaultPath ?? null;
    if (!certPath) {
      const selected = await openDialog({
        multiple: false,
        title: "Select CA Certificate (Proxyman / Charles / mitmproxy)",
        filters: [
          { name: "CA Certificates", extensions: ["pem", "crt", "cer", "der"] },
        ],
      });
      if (!selected || Array.isArray(selected)) return;
      certPath = selected;
    }

    setCertBusy(true);
    try {
      const res = await api.pushCaCertToDevice(activeSerial, certPath);
      if (res.success) {
        addToast({
          kind: "success",
          title: "CA certificate pushed",
          message: res.message,
        });
      } else {
        addToast({
          kind: "error",
          title: "Failed to push certificate",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to push certificate",
        message: formatError(err),
      });
    } finally {
      setCertBusy(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...entries].reverse().filter((e) => {
      if (protocolFilter !== "all" && e.protocol !== protocolFilter) return false;
      if (quickFilter === "GET" || quickFilter === "POST" || quickFilter === "CONNECT") {
        if (e.method !== quickFilter) return false;
      } else if (quickFilter === "2xx") {
        if (e.status === null || e.status < 200 || e.status >= 300) return false;
      } else if (quickFilter === "err") {
        if (!e.error && (e.status === null || e.status < 400)) return false;
      }
      if (!q) return true;
      return (
        e.host.toLowerCase().includes(q) ||
        e.url.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        (e.contentType?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [entries, search, protocolFilter, quickFilter]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId],
  );

  const stats = useMemo(() => {
    let httpCount = 0;
    let httpsCount = 0;
    let totalBytes = 0;
    for (const e of entries) {
      if (e.protocol === "https") httpsCount += 1;
      else httpCount += 1;
      totalBytes += e.bytesSent + e.bytesReceived;
    }
    return { total: entries.length, httpCount, httpsCount, totalBytes };
  }, [entries]);

  return (
    <div className="flex h-full flex-col gap-4 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            <Radio className="h-5 w-5 text-emerald-500" />
            Network Capture
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Built-in HTTP/HTTPS forward proxy for inspecting device traffic in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
            <span
              className={`h-2 w-2 rounded-full ${
                isCapturing ? "animate-pulse bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
              }`}
            />
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              {isCapturing
                ? `Listening :${activePort} (${activeEngine === "mitmproxy" ? "mitmproxy" : "Built-in"})`
                : "Stopped"}
            </span>
          </div>

          <div
            className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900"
            title="Choose proxy engine"
          >
            <button
              type="button"
              disabled={isCapturing}
              onClick={() => handleSelectEngine("builtin")}
              className={`rounded-md px-2 py-1 font-medium transition-colors disabled:opacity-60 ${
                engine === "builtin"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              Built-in
            </button>
            <button
              type="button"
              disabled={isCapturing || !extTools?.mitmproxyInstalled}
              onClick={() => handleSelectEngine("mitmproxy")}
              title={
                extTools?.mitmproxyInstalled
                  ? "Use mitmproxy for HTTPS decryption (requires CA cert)"
                  : "Install mitmproxy first (brew install mitmproxy)"
              }
              className={`rounded-md px-2 py-1 font-medium transition-colors disabled:opacity-50 ${
                engine === "mitmproxy"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              mitmproxy
            </button>
          </div>

          <input
            type="number"
            min={1024}
            max={65535}
            value={portInput}
            disabled={isCapturing}
            onChange={(e) => setPortInput(e.target.value)}
            className="w-20 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-xs text-zinc-800 outline-none focus:border-emerald-500 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            title="Proxy port (1024-65535)"
          />

          <button
            type="button"
            onClick={() => void handleToggleServer()}
            disabled={busy}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-60 ${
              isCapturing
                ? "bg-rose-600 hover:bg-rose-500"
                : "bg-emerald-600 hover:bg-emerald-500"
            }`}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isCapturing ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            {isCapturing ? "Stop Proxy" : "Start Proxy"}
          </button>
        </div>
      </div>

      {/* Target App Selector */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-[260px] flex-1 items-center gap-2">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Target App
            </span>
            <AppSelector
              apps={apps}
              value={targetPackage}
              onChange={setTargetPackage}
              disabled={!activeSerial || loadingApps}
              allLabel="— All Device Traffic —"
              className="w-full"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={includeSystem}
              onChange={(e) => setIncludeSystem(e.target.checked)}
              className="rounded border-zinc-300 text-emerald-500 focus:ring-emerald-500"
            />
            System apps
          </label>

          <button
            type="button"
            disabled={!activeSerial || loadingApps}
            onClick={() => void loadApps()}
            title="Refresh installed apps"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingApps ? "animate-spin" : ""}`} />
          </button>

          {targetPackage && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!activeSerial || appActionBusy}
                onClick={() => void handleLaunchTargetApp()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
              >
                <Play className="h-3 w-3 fill-current" />
                Launch
              </button>
              <button
                type="button"
                disabled={!activeSerial || appActionBusy}
                onClick={() => void handleForceStopTargetApp()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>
            </div>
          )}
        </div>

        {targetPackage && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Android&apos;s global HTTP proxy routes all device traffic through the proxy — strict per-app filtering isn&apos;t supported without a VPN/root helper. Use <span className="font-medium text-zinc-700 dark:text-zinc-300">Stop</span> and <span className="font-medium text-zinc-700 dark:text-zinc-300">Launch</span> to capture a fresh session for <code className="font-mono text-zinc-700 dark:text-zinc-300">{targetPackage}</code>.
          </p>
        )}
      </div>

      {/* Device Proxy & Info Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <Wifi className="h-3.5 w-3.5 text-emerald-500" />
            <span>Host LAN:</span>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              {status?.lanIp ?? "—"}:{activePort}
            </code>
          </div>
          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <span>Device Proxy:</span>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              {activeSerial ? (deviceProxy ?? "None") : "No device"}
            </code>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy || !isCapturing}
            onClick={() => void handleApplyDeviceProxy(recommendedTarget, false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
          >
            Set Proxy ({recommendedTarget})
          </button>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy || !isCapturing}
            onClick={() => void handleApplyDeviceProxy(`127.0.0.1:${activePort}`, true)}
            title="Uses adb reverse so USB devices can route without LAN Wi-Fi"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            USB Reverse
          </button>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy || !deviceProxy}
            onClick={() => void handleClearDeviceProxy()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
            Clear Proxy
          </button>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Info className="h-3.5 w-3.5" />
            HTTPS Note
            {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* External Proxy Presets (Proxyman / Charles) & CA Cert Push */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            External Proxy:
          </span>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy}
            onClick={() => void handleUseExternalPreset(9090)}
            title="Stop local capture and route device to Proxyman on port 9090"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                extTools?.proxymanInstalled ? "bg-emerald-500" : "bg-zinc-400"
              }`}
            />
            Proxyman (:9090)
          </button>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy}
            onClick={() => void handleUseExternalPreset(8888)}
            title="Stop local capture and route device to Charles Proxy on port 8888"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                extTools?.charlesInstalled ? "bg-emerald-500" : "bg-zinc-400"
              }`}
            />
            Charles (:8888)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeSerial || certBusy}
            onClick={() => void handlePushCaCert(null)}
            title="Push a Proxyman, Charles, or mitmproxy CA certificate (.pem/.crt/.cer) to /sdcard/Download and open Android's cert installer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            {certBusy ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <FileKey2 className="h-3 w-3" />
            )}
            Push CA Cert (ADB)
          </button>

          {extTools?.mitmproxyCertPath && (
            <button
              type="button"
              disabled={!activeSerial || certBusy}
              onClick={() => void handlePushCaCert(extTools.mitmproxyCertPath)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              Use mitmproxy CA
            </button>
          )}
        </div>
      </div>

      {/* Collapsible HTTPS / Cert Guide */}
      {showGuide && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-zinc-700 dark:text-zinc-300">
          <p className="font-medium text-amber-800 dark:text-amber-300">
            What this built-in proxy captures without installing a certificate
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-zinc-600 dark:text-zinc-400">
            <li>
              <strong className="text-zinc-800 dark:text-zinc-200">Plain HTTP:</strong> full URL, headers, status code, timing, and request/response body previews.
            </li>
            <li>
              <strong className="text-zinc-800 dark:text-zinc-200">HTTPS (CONNECT tunnel):</strong> destination host/port, status, duration, and bytes transferred — payloads stay encrypted.
            </li>
            <li>
              <strong className="text-zinc-800 dark:text-zinc-200">Own debug apps (HTTPS body decryption):</strong> pair your app with a debug CA proxy (such as <code className="font-mono">mitmproxy</code>) and add this debug-only config:
            </li>
          </ul>
          <div className="relative mt-2 rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => void handleCopySnippet()}
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[10px] text-zinc-200 hover:bg-zinc-700"
            >
              {copiedSnippet ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedSnippet ? "Copied" : "Copy"}
            </button>
            <pre className="overflow-x-auto pr-16">{NETWORK_SECURITY_CONFIG_SNIPPET}</pre>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            Third-party apps like YouTube and Gmail enforce system-only CA trust, certificate pinning, and often QUIC/HTTP3 (UDP 443), so they cannot be decrypted through an HTTP proxy.
          </p>
        </div>
      )}

      {/* Filter & Stats Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter host, URL, method..."
              className="w-56 rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-3 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            />
          </div>

          <div className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
            {(["all", "http", "https"] as ProtocolFilter[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProtocolFilter(p)}
                className={`rounded-md px-2 py-1 font-medium uppercase ${
                  protocolFilter === p
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(["all", "GET", "POST", "CONNECT", "2xx", "err"] as QuickFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setQuickFilter(f)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  quickFilter === f
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-zinc-200 bg-white text-zinc-500 hover:text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                {f === "err" ? "4xx/5xx" : f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>
            <strong className="text-zinc-700 dark:text-zinc-200">{stats.total}</strong> req
          </span>
          <span>•</span>
          <span>{stats.httpCount} HTTP</span>
          <span>•</span>
          <span>{stats.httpsCount} HTTPS</span>
          <span>•</span>
          <span>{formatBytes(stats.totalBytes)}</span>
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={handleExportJson}
            title="Export filtered capture as JSON"
            className="ml-1 inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Download className="h-3 w-3" />
            Export
          </button>
          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => void handleClearEntries()}
            title="Clear captured entries"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Request list */}
        <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-7">
          <div className="grid grid-cols-[64px_76px_1fr_72px_68px_68px] gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
            <span>Status</span>
            <span>Method</span>
            <span>Host / Path</span>
            <span className="text-right">Size</span>
            <span className="text-right">Time</span>
            <span className="text-right">At</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {filteredEntries.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                <Radio className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                <p className="font-medium text-zinc-700 dark:text-zinc-300">
                  {isCapturing ? "Waiting for traffic…" : "Proxy is stopped"}
                </p>
                <p className="mt-1 max-w-xs text-[11px]">
                  {isCapturing
                    ? "Open a browser or app on your Android device to inspect live requests."
                    : "Choose Built-in or mitmproxy and click Start Proxy to capture traffic and auto-route your device."}
                </p>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isSelected = entry.id === selectedId;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(entry.id);
                      setDetailTab(entry.encrypted ? "overview" : "overview");
                    }}
                    className={`grid w-full grid-cols-[64px_76px_1fr_72px_68px_68px] items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-emerald-500/10"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    }`}
                  >
                    <span
                      className={`inline-flex w-fit items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                        entry.status,
                        entry.error,
                      )}`}
                    >
                      {entry.status ?? (entry.error ? "ERR" : "…")}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                      {entry.encrypted ? (
                        <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                      ) : (
                        <Unlock className="h-3 w-3 shrink-0 text-emerald-500" />
                      )}
                      {entry.method}
                    </span>
                    <div className="min-w-0 truncate">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.host}
                      </span>
                      {entry.path && (
                        <span className="ml-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {entry.path}
                        </span>
                      )}
                    </div>
                    <span className="text-right font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {formatBytes(entry.bytesSent + entry.bytesReceived)}
                    </span>
                    <span className="text-right font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {entry.durationMs !== null ? `${entry.durationMs}ms` : "…"}
                    </span>
                    <span className="text-right font-mono text-[10px] text-zinc-400">
                      {formatTime(entry.timestamp)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Details inspector */}
        <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-5">
          {!selectedEntry ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Select a captured request to inspect headers, metadata, and payload previews.
            </div>
          ) : (
            <>
              <div className="border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                        selectedEntry.status,
                        selectedEntry.error,
                      )}`}
                    >
                      {selectedEntry.status ?? (selectedEntry.error ? "ERR" : "PENDING")}
                    </span>
                    <span className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {selectedEntry.method} {selectedEntry.url}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex gap-1">
                  {(["overview", "request", "response"] as DetailTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDetailTab(tab)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                        detailTab === tab
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 text-xs">
                {detailTab === "overview" && (
                  <div className="space-y-3">
                    {selectedEntry.encrypted && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <Lock className="h-3.5 w-3.5" />
                          Encrypted HTTPS Tunnel
                        </div>
                        <p className="mt-1 opacity-90">
                          Only connection metadata (host, port, duration, bytes transferred) is visible without a debug CA certificate configured in the app.
                        </p>
                      </div>
                    )}
                    {selectedEntry.error && (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                        {selectedEntry.error}
                      </div>
                    )}
                    <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-[11px]">
                      <dt className="text-zinc-500 dark:text-zinc-400">Protocol</dt>
                      <dd className="font-mono uppercase text-zinc-900 dark:text-zinc-100">
                        {selectedEntry.protocol}
                      </dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Host</dt>
                      <dd className="break-all font-mono text-zinc-900 dark:text-zinc-100">
                        {selectedEntry.host}:{selectedEntry.port}
                      </dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Duration</dt>
                      <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                        {selectedEntry.durationMs !== null ? `${selectedEntry.durationMs} ms` : "In progress"}
                      </dd>
                      <dt className="text-zinc-500 dark:text-zinc-400">Sent / Recv</dt>
                      <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                        {formatBytes(selectedEntry.bytesSent)} ↑ / {formatBytes(selectedEntry.bytesReceived)} ↓
                      </dd>
                      {selectedEntry.contentType && (
                        <>
                          <dt className="text-zinc-500 dark:text-zinc-400">Content-Type</dt>
                          <dd className="break-all font-mono text-zinc-900 dark:text-zinc-100">
                            {selectedEntry.contentType}
                          </dd>
                        </>
                      )}
                      <dt className="text-zinc-500 dark:text-zinc-400">Timestamp</dt>
                      <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                        {selectedEntry.timestamp}
                      </dd>
                    </dl>
                  </div>
                )}

                {detailTab === "request" && (
                  <div className="space-y-3">
                    <div>
                      <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Headers
                      </h4>
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                        {Object.keys(selectedEntry.requestHeaders).length === 0 ? (
                          <span className="text-zinc-400">No headers captured</span>
                        ) : (
                          Object.entries(selectedEntry.requestHeaders).map(([k, v]) => (
                            <div key={k} className="break-all py-0.5">
                              <span className="text-emerald-600 dark:text-emerald-400">{k}:</span>{" "}
                              <span className="text-zinc-700 dark:text-zinc-300">{v}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    <div>
                      <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Body Preview
                      </h4>
                      {selectedEntry.requestBodyPreview ? (
                        <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
                          {prettyBody(selectedEntry.requestBodyPreview)}
                        </pre>
                      ) : (
                        <p className="text-[11px] text-zinc-400">
                          {selectedEntry.encrypted
                            ? "Encrypted payload (HTTPS tunnel)"
                            : "No request body"}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {detailTab === "response" && (
                  <div className="space-y-3">
                    <div>
                      <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Headers
                      </h4>
                      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                        {Object.keys(selectedEntry.responseHeaders).length === 0 ? (
                          <span className="text-zinc-400">
                            {selectedEntry.encrypted
                              ? "Encrypted response headers (HTTPS tunnel)"
                              : "No headers captured"}
                          </span>
                        ) : (
                          Object.entries(selectedEntry.responseHeaders).map(([k, v]) => (
                            <div key={k} className="break-all py-0.5">
                              <span className="text-emerald-600 dark:text-emerald-400">{k}:</span>{" "}
                              <span className="text-zinc-700 dark:text-zinc-300">{v}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    <div>
                      <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Body Preview
                        {selectedEntry.bodyTruncated && (
                          <span className="ml-1.5 text-[10px] font-normal text-amber-500">
                            (truncated to 64 KB)
                          </span>
                        )}
                      </h4>
                      {selectedEntry.responseBodyPreview ? (
                        <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
                          {prettyBody(selectedEntry.responseBodyPreview)}
                        </pre>
                      ) : (
                        <p className="text-[11px] text-zinc-400">
                          {selectedEntry.encrypted
                            ? "Encrypted payload (HTTPS tunnel)"
                            : "No response body"}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
