import { useCallback, useEffect, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { api } from "../../lib/tauri";
import type { ExternalProxyTools, ProxyStatus } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import { useCaptureEntries } from "./useCaptureEntries";
import {
  DEFAULT_PORTS,
  NETWORK_SECURITY_CONFIG_SNIPPET,
  type CaptureEngine,
} from "./utils";

export function useNetworkCapture(activeSerial: string | null, isEmulator: boolean) {
  const addToast = useUiStore((s) => s.addToast);
  const captureEntries = useCaptureEntries();
  const { setEntries } = captureEntries;

  const [status, setStatus] = useState<ProxyStatus | null>(null);
  const [extTools, setExtTools] = useState<ExternalProxyTools | null>(null);
  const [engine, setEngine] = useState<CaptureEngine>("builtin");
  const [portInput, setPortInput] = useState(String(DEFAULT_PORTS.builtin));
  const [busy, setBusy] = useState(false);
  const [certBusy, setCertBusy] = useState(false);
  const [deviceProxyBusy, setDeviceProxyBusy] = useState(false);
  const [deviceProxy, setDeviceProxy] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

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
  }, [setEntries]);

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
      addToast({ kind: "error", title: "Proxy error", message: formatError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDeviceProxy = async (target: string, reverseFirst = false) => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device", message: "Select an Android device first." });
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
        addToast({ kind: "error", title: "Failed to set proxy", message: res.message || res.stderr });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Failed to set proxy", message: formatError(err) });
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
      addToast({ kind: "info", title: "Device proxy cleared", message: `Removed global HTTP proxy from ${activeSerial}.` });
    } catch (err) {
      addToast({ kind: "error", title: "Failed to clear proxy", message: formatError(err) });
    } finally {
      setDeviceProxyBusy(false);
    }
  };

  const handleUseExternalPreset = async (port: number) => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device", message: "Select an Android device first." });
      return;
    }
    setDeviceProxyBusy(true);
    try {
      if (isCapturing) await stopActiveCapture();
      const target = isEmulator ? `10.0.2.2:${port}` : `${status?.lanIp ?? "127.0.0.1"}:${port}`;
      const res = await api.setHttpProxy(activeSerial, target);
      if (res.success) {
        setDeviceProxy(target);
        addToast({ kind: "success", title: "External proxy active", message: `Set ${activeSerial} HTTP proxy to ${target}.` });
      } else {
        addToast({ kind: "error", title: "Failed to set proxy", message: res.message || res.stderr });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Failed to set proxy", message: formatError(err) });
    } finally {
      setDeviceProxyBusy(false);
    }
  };

  const handlePushCaCert = async (defaultPath?: string | null) => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device", message: "Select an Android device before pushing a certificate." });
      return;
    }
    let certPath = defaultPath ?? null;
    if (!certPath) {
      const selected = await openDialog({
        multiple: false,
        title: "Select CA Certificate (Proxyman / Charles / mitmproxy)",
        filters: [{ name: "CA Certificates", extensions: ["pem", "crt", "cer", "der"] }],
      });
      if (!selected || Array.isArray(selected)) return;
      certPath = selected;
    }
    setCertBusy(true);
    try {
      const res = await api.pushCaCertToDevice(activeSerial, certPath);
      addToast(
        res.success
          ? { kind: "success", title: "CA certificate pushed", message: res.message }
          : { kind: "error", title: "Failed to push certificate", message: res.message || res.stderr },
      );
    } catch (err) {
      addToast({ kind: "error", title: "Failed to push certificate", message: formatError(err) });
    } finally {
      setCertBusy(false);
    }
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

  return {
    ...captureEntries,
    status,
    extTools,
    engine,
    portInput,
    setPortInput,
    busy,
    certBusy,
    deviceProxyBusy,
    deviceProxy,
    showGuide,
    setShowGuide,
    copiedSnippet,
    activeEngine,
    isCapturing,
    activePort,
    recommendedTarget,
    handleSelectEngine,
    handleToggleServer,
    handleApplyDeviceProxy,
    handleClearDeviceProxy,
    handleCopySnippet,
    handleUseExternalPreset,
    handlePushCaCert,
  };
}
