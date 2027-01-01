import { invoke } from "@tauri-apps/api/core";
import type {
  CommandResult,
  DeviceMetrics,
  EventLogEntry,
  EventLogExportResult,
  EventLogStats,
  ExternalProxyTools,
  GpsLocation,
  LogcatConfig,
  LogcatEntry,
  MetroStatus,
  NetworkDropConfig,
  NetworkState,
  NetworkThrottleStatus,
  ProxyCaptureEntry,
  ProxyStatus,
} from "../types";

export const networkDebugApi = {
  // Network & GPS
  getNetworkState: (serial: string) =>
    invoke<NetworkState>("get_network_state", { serial }),
  setWifiEnabled: (serial: string, enabled: boolean) =>
    invoke<CommandResult>("set_wifi_enabled", { serial, enabled }),
  setDataEnabled: (serial: string, enabled: boolean) =>
    invoke<CommandResult>("set_data_enabled", { serial, enabled }),
  setAirplaneMode: (serial: string, enabled: boolean) =>
    invoke<CommandResult>("set_airplane_mode", { serial, enabled }),
  setHttpProxy: (serial: string, proxy: string | null) =>
    invoke<CommandResult>("set_http_proxy", { serial, proxy }),
  setMockGps: (serial: string, location: GpsLocation) =>
    invoke<CommandResult>("set_mock_gps", { serial, location }),
  getNetworkThrottle: (serial: string) =>
    invoke<NetworkThrottleStatus>("get_network_throttle", { serial }),
  setNetworkThrottle: (
    serial: string,
    speed: string | null,
    delay: string | null,
  ) => invoke<NetworkThrottleStatus>("set_network_throttle", { serial, speed, delay }),
  resetNetworkThrottle: (serial: string) =>
    invoke<NetworkThrottleStatus>("reset_network_throttle", { serial }),
  startNetworkDropSim: (config: NetworkDropConfig) =>
    invoke<void>("start_network_drop_sim", { config }),
  stopNetworkDropSim: () => invoke<void>("stop_network_drop_sim"),

  // React Native / Metro Debug
  startRnLogCapture: (serial: string, filter?: string) =>
    invoke<void>("start_rn_log_capture", { serial, filter: filter ?? null }),
  stopRnLogCapture: () => invoke<void>("stop_rn_log_capture"),
  clearDeviceLogs: (serial: string) =>
    invoke<CommandResult>("clear_device_logs", { serial }),
  setupMetroReverse: (serial: string, port: number) =>
    invoke<CommandResult>("setup_metro_reverse", { serial, port }),
  probeMetroStatus: (port: number) =>
    invoke<MetroStatus>("probe_metro_status", { port }),
  launchAppPackage: (serial: string, packageName: string) =>
    invoke<CommandResult>("launch_app_package", { serial, packageName }),

  // Monitor & Logcat / Shell
  getDeviceMetrics: (serial: string, packageName?: string | null) =>
    invoke<DeviceMetrics>("get_device_metrics", {
      serial,
      packageName: packageName ?? null,
    }),
  getAppPids: (serial: string, packageName: string) =>
    invoke<number[]>("get_app_pids", { serial, packageName }),
  startLogcatStream: (config: LogcatConfig) =>
    invoke<void>("start_logcat_stream", { config }),
  stopLogcatStream: () => invoke<void>("stop_logcat_stream"),
  getCrashLogs: (serial: string, packageName?: string | null) =>
    invoke<LogcatEntry[]>("get_crash_logs", {
      serial,
      packageName: packageName ?? null,
    }),
  openExternalShell: (serial: string) =>
    invoke<void>("open_external_shell", { serial }),

  // Built-in Network Capture Proxy
  getProxyStatus: () => invoke<ProxyStatus>("get_proxy_status"),
  startProxyServer: (port: number) =>
    invoke<ProxyStatus>("start_proxy_server", { port }),
  stopProxyServer: () => invoke<void>("stop_proxy_server"),
  getProxyEntries: () => invoke<ProxyCaptureEntry[]>("get_proxy_entries"),
  clearProxyEntries: () => invoke<void>("clear_proxy_entries"),
  detectExternalProxyTools: () =>
    invoke<ExternalProxyTools>("detect_external_proxy_tools"),
  pushCaCertToDevice: (serial: string, certPath: string) =>
    invoke<CommandResult>("push_ca_cert_to_device", { serial, certPath }),
  startMitmproxyCapture: (port: number) =>
    invoke<ExternalProxyTools>("start_mitmproxy_capture", { port }),
  stopMitmproxyCapture: () => invoke<void>("stop_mitmproxy_capture"),

  // Event Log & ADB Command Log
  getEventLogs: (params?: {
    limit?: number;
    category?: string;
    search?: string;
    successOnly?: boolean;
    failedOnly?: boolean;
    serial?: string;
    days?: number;
  }) =>
    invoke<EventLogEntry[]>("get_event_logs", {
      limit: params?.limit ?? 500,
      category: params?.category ?? null,
      search: params?.search ?? null,
      successOnly: params?.successOnly ?? false,
      failedOnly: params?.failedOnly ?? false,
      serial: params?.serial ?? null,
      days: params?.days ?? null,
    }),
  getEventLogStats: () => invoke<EventLogStats>("get_event_log_stats"),
  exportEventLogsGzip: (params?: {
    savePath?: string | null;
    days?: number | null;
    category?: string | null;
    search?: string | null;
    serial?: string | null;
  }) =>
    invoke<EventLogExportResult>("export_event_logs_gzip", {
      savePath: params?.savePath ?? null,
      days: params?.days ?? null,
      category: params?.category ?? null,
      search: params?.search ?? null,
      serial: params?.serial ?? null,
    }),
  clearEventLogs: () => invoke<EventLogStats>("clear_event_logs"),
  recordAppEvent: (params: {
    category: string;
    action: string;
    command: string;
    message?: string;
    success?: boolean;
    serial?: string | null;
  }) =>
    invoke<EventLogEntry>("record_app_event", {
      category: params.category,
      action: params.action,
      command: params.command,
      message: params.message ?? null,
      success: params.success ?? true,
      serial: params.serial ?? null,
    }),
};
