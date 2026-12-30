import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppExitReason,
  AppLinkInfo,
  AppPackage,
  AppPermissionsSnapshot,
  AvdInfo,
  BatteryStatus,
  CommandResult,
  DevOptionsState,
  DeviceInfo,
  DeviceMetrics,
  DisplayInfo,
  DozeStatus,
  EnvStatus,
  EventLogEntry,
  EventLogExportResult,
  EventLogStats,
  ExternalProxyTools,
  FileListResult,
  FilePreviewResult,
  GfxInfoSummary,
  GpsLocation,
  IntentExecResult,
  IntentRequest,
  LogcatConfig,
  LogcatEntry,
  MacroAction,
  MacroPlaybackConfig,
  MacroPlaybackEvent,
  MacroScript,
  MdnsService,
  MetroStatus,
  NetworkDropConfig,
  NetworkDropEvent,
  NetworkState,
  NetworkThrottleStatus,
  OcrDetectionResult,
  OcrStatus,
  PerfRenderFlags,
  ProxyCaptureEntry,
  ProxyStatus,
  RnLogEntry,
  RnNetworkEntry,
  ScreenPreview,
  ScreenSimApplyResult,
  ScreenSimState,
  ScrcpyConfig,
  ScrcpySession,
  TopActivityInfo,
  TroubleshootReport,
  UiDebugFlags,
  UiSnapshot,
  WifiPairingEvent,
  WifiQrPayload,
} from "./types";

export const api = {
  // Environment
  checkEnvironment: () => invoke<EnvStatus>("check_environment"),
  resolveBinary: (tool: string) => invoke<string | null>("resolve_binary", { tool }),

  // Devices
  listDevices: () => invoke<DeviceInfo[]>("list_devices"),
  getDeviceInfo: (serial: string) => invoke<DeviceInfo>("get_device_info", { serial }),
  startDeviceTracker: () => invoke<void>("start_device_tracker"),

  // Wireless & QR
  wifiConnect: (address: string) => invoke<CommandResult>("wifi_connect", { address }),
  wifiDisconnect: (address: string) =>
    invoke<CommandResult>("wifi_disconnect", { address }),
  wifiPair: (address: string, code: string) =>
    invoke<CommandResult>("wifi_pair", { address, code }),
  generateWifiQr: () => invoke<WifiQrPayload>("generate_wifi_qr"),
  listMdnsServices: () => invoke<MdnsService[]>("list_mdns_services"),
  startWifiQrWatcher: (serviceName: string, password: string) =>
    invoke<void>("start_wifi_qr_watcher", { serviceName, password }),
  stopWifiQrWatcher: () => invoke<void>("stop_wifi_qr_watcher"),

  // Connection Troubleshooter
  restartAdbServer: () => invoke<CommandResult>("restart_adb_server"),
  diagnoseConnection: (mode: "wireless" | "cable", target?: string | null) =>
    invoke<TroubleshootReport>("diagnose_connection", {
      mode,
      target: target ?? null,
    }),
  resetUsbTcpip: (serial: string, port?: number) =>
    invoke<CommandResult>("reset_usb_tcpip", {
      serial,
      port: port ?? 5555,
    }),

  // Display, Keys & Media
  getDisplayInfo: (serial: string) => invoke<DisplayInfo>("get_display_info", { serial }),
  setResolution: (serial: string, size: string) =>
    invoke<CommandResult>("set_resolution", { serial, size }),
  setDensity: (serial: string, density: number | null) =>
    invoke<CommandResult>("set_density", { serial, density }),

  // Screen Simulator
  getScreenSimState: (serial: string) =>
    invoke<ScreenSimState>("get_screen_sim_state", { serial }),
  applyScreenConfig: (params: {
    serial: string;
    width?: number | null;
    height?: number | null;
    density?: number | null;
    cutoutOverlay?: string | null;
  }) =>
    invoke<ScreenSimApplyResult>("apply_screen_config", {
      serial: params.serial,
      width: params.width ?? null,
      height: params.height ?? null,
      density: params.density ?? null,
      cutoutOverlay: params.cutoutOverlay ?? null,
    }),
  setCutoutOverlay: (serial: string, overlayPackage: string | null) =>
    invoke<CommandResult>("set_cutout_overlay", {
      serial,
      overlayPackage,
    }),
  resetScreenConfig: (serial: string) =>
    invoke<ScreenSimApplyResult>("reset_screen_config", { serial }),
  sendKeyevent: (serial: string, keycode: number) =>
    invoke<CommandResult>("send_keyevent", { serial, keycode }),
  takeScreenshot: (serial: string, savePath?: string) =>
    invoke<string>("take_screenshot", { serial, savePath: savePath ?? null }),
  captureScreenPreview: (serial: string) =>
    invoke<ScreenPreview>("capture_screen_preview", { serial }),
  recordScreenClip: (serial: string, durationSecs: number, savePath?: string) =>
    invoke<string>("record_screen_clip", {
      serial,
      durationSecs,
      savePath: savePath ?? null,
    }),
  runShellCommand: (serial: string, command: string) =>
    invoke<CommandResult>("run_shell_command", { serial, command }),

  // Scrcpy
  buildScrcpyArgs: (config: ScrcpyConfig) =>
    invoke<string[]>("build_scrcpy_args", { config }),
  launchScrcpy: (config: ScrcpyConfig) =>
    invoke<ScrcpySession>("launch_scrcpy", { config }),
  stopScrcpy: (serial: string) => invoke<boolean>("stop_scrcpy", { serial }),
  listScrcpySessions: () => invoke<ScrcpySession[]>("list_scrcpy_sessions"),

  // Apps
  listApps: (serial: string, includeSystem: boolean) =>
    invoke<AppPackage[]>("list_apps", { serial, includeSystem }),
  installApk: (serial: string, apkPath: string) =>
    invoke<CommandResult>("install_apk", { serial, apkPath }),
  uninstallApp: (serial: string, packageName: string) =>
    invoke<CommandResult>("uninstall_app", { serial, packageName }),
  clearAppData: (serial: string, packageName: string) =>
    invoke<CommandResult>("clear_app_data", { serial, packageName }),
  forceStopApp: (serial: string, packageName: string) =>
    invoke<CommandResult>("force_stop_app", { serial, packageName }),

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

  // Macro Engine
  startMacroRecording: (serial: string) =>
    invoke<void>("start_macro_recording", { serial }),
  stopMacroRecording: (name?: string) =>
    invoke<MacroScript>("stop_macro_recording", { name: name ?? null }),
  playMacro: (config: MacroPlaybackConfig) => invoke<void>("play_macro", { config }),
  stopMacroPlayback: () => invoke<void>("stop_macro_playback"),
  parseGeteventSample: (
    rawLog: string,
    screenWidth: number,
    screenHeight: number,
    maxX: number,
    maxY: number,
  ) =>
    invoke<MacroAction[]>("parse_getevent_sample", {
      rawLog,
      screenWidth,
      screenHeight,
      maxX,
      maxY,
    }),
  saveMacroJson: (path: string, script: MacroScript) =>
    invoke<string>("save_macro_json", { path, script }),
  loadMacroJson: (path: string) => invoke<MacroScript>("load_macro_json", { path }),

  // Timezone
  getTimezone: (serial: string) => invoke<string | null>("get_timezone", { serial }),
  setTimezone: (serial: string, timezone: string) =>
    invoke<CommandResult>("set_timezone", { serial, timezone }),

  // Emulator / AVD Management
  listAvds: () => invoke<AvdInfo[]>("list_avds"),
  launchAvd: (name: string, wipeData: boolean, coldBoot = false) =>
    invoke<CommandResult>("launch_avd", { name, wipeData, coldBoot }),
  cloneAvd: (sourceName: string, newName: string) =>
    invoke<AvdInfo>("clone_avd", { sourceName, newName }),
  wipeAvd: (name: string) => invoke<CommandResult>("wipe_avd", { name }),
  deleteAvd: (name: string) => invoke<CommandResult>("delete_avd", { name }),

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

  // Deep Link & Intent Tester
  sendIntent: (serial: string, req: IntentRequest) =>
    invoke<IntentExecResult>("send_intent", { serial, req }),
  getAppLinks: (serial: string, packageName: string) =>
    invoke<AppLinkInfo>("get_app_links", { serial, packageName }),
  verifyAppLinks: (serial: string, packageName: string) =>
    invoke<CommandResult>("verify_app_links", { serial, packageName }),
  getTopActivity: (serial: string) =>
    invoke<TopActivityInfo>("get_top_activity", { serial }),

  // UI Layout & Hierarchy Inspector
  captureUiSnapshot: (serial: string) =>
    invoke<UiSnapshot>("capture_ui_snapshot", { serial }),
  tapPoint: (serial: string, x: number, y: number) =>
    invoke<CommandResult>("tap_point", { serial, x, y }),
  getUiDebugFlags: (serial: string) =>
    invoke<UiDebugFlags>("get_ui_debug_flags", { serial }),
  setLayoutBounds: (serial: string, enabled: boolean) =>
    invoke<CommandResult>("set_layout_bounds", { serial, enabled }),
  setGpuOverdraw: (serial: string, mode: string) =>
    invoke<CommandResult>("set_gpu_overdraw", { serial, mode }),

  // App Permissions & AppOps
  getAppPermissions: (serial: string, packageName: string) =>
    invoke<AppPermissionsSnapshot>("get_app_permissions", { serial, packageName }),
  setRuntimePermission: (
    serial: string,
    packageName: string,
    permission: string,
    grant: boolean,
  ) =>
    invoke<CommandResult>("set_runtime_permission", {
      serial,
      packageName,
      permission,
      grant,
    }),
  resetAppPermissions: (serial: string, packageName: string) =>
    invoke<CommandResult>("reset_app_permissions", { serial, packageName }),
  setAppOp: (serial: string, packageName: string, op: string, mode: string) =>
    invoke<CommandResult>("set_app_op", { serial, packageName, op, mode }),
  resetAppOps: (serial: string, packageName: string) =>
    invoke<CommandResult>("reset_app_ops", { serial, packageName }),

  // Device File Explorer & App Sandbox
  listDeviceFiles: (serial: string, path: string, packageName?: string | null) =>
    invoke<FileListResult>("list_device_files", {
      serial,
      path,
      packageName: packageName ?? null,
    }),
  readDeviceFilePreview: (
    serial: string,
    path: string,
    packageName?: string | null,
    maxBytes?: number | null,
  ) =>
    invoke<FilePreviewResult>("read_device_file_preview", {
      serial,
      path,
      packageName: packageName ?? null,
      maxBytes: maxBytes ?? null,
    }),
  pullDeviceFile: (
    serial: string,
    remotePath: string,
    localPath: string,
    packageName?: string | null,
  ) =>
    invoke<CommandResult>("pull_device_file", {
      serial,
      remotePath,
      localPath,
      packageName: packageName ?? null,
    }),
  pushDeviceFile: (serial: string, localPath: string, remotePath: string) =>
    invoke<CommandResult>("push_device_file", { serial, localPath, remotePath }),
  deleteDeviceFile: (
    serial: string,
    remotePath: string,
    packageName?: string | null,
  ) =>
    invoke<CommandResult>("delete_device_file", {
      serial,
      remotePath,
      packageName: packageName ?? null,
    }),

  // Performance, Jank & Exit-Info Profiler
  getAppExitInfo: (serial: string, packageName?: string | null) =>
    invoke<AppExitReason[]>("get_app_exit_info", {
      serial,
      packageName: packageName ?? null,
    }),
  getGfxInfo: (serial: string, packageName: string) =>
    invoke<GfxInfoSummary>("get_gfx_info", { serial, packageName }),
  resetGfxInfo: (serial: string, packageName: string) =>
    invoke<CommandResult>("reset_gfx_info", { serial, packageName }),
  capturePerfettoTrace: (serial: string, durationSecs: number, savePath: string) =>
    invoke<CommandResult>("capture_perfetto_trace", {
      serial,
      durationSecs,
      savePath,
    }),
  captureBugreport: (serial: string, savePath: string) =>
    invoke<CommandResult>("capture_bugreport", { serial, savePath }),
  getPerfRenderFlags: (serial: string) =>
    invoke<PerfRenderFlags>("get_perf_render_flags", { serial }),
  setPerfRenderFlags: (
    serial: string,
    overdraw?: string | null,
    profileMode?: string | null,
  ) =>
    invoke<CommandResult>("set_perf_render_flags", {
      serial,
      overdraw: overdraw ?? null,
      profileMode: profileMode ?? null,
    }),

  // Power, Doze & Dev Options Simulator
  getBatteryStatus: (serial: string) =>
    invoke<BatteryStatus>("get_battery_status", { serial }),
  setBatterySimulation: (
    serial: string,
    level: number | null,
    charging: boolean | null,
    tempTenthsC: number | null,
  ) =>
    invoke<CommandResult>("set_battery_simulation", {
      serial,
      level,
      charging,
      tempTenthsC,
    }),
  resetBatterySimulation: (serial: string) =>
    invoke<CommandResult>("reset_battery_simulation", { serial }),
  getDozeStatus: (serial: string) =>
    invoke<DozeStatus>("get_doze_status", { serial }),
  setDozeAction: (serial: string, action: string) =>
    invoke<CommandResult>("set_doze_action", { serial, action }),
  setDozeWhitelist: (serial: string, packageName: string, add: boolean) =>
    invoke<CommandResult>("set_doze_whitelist", { serial, packageName, add }),
  getStandbyBucket: (serial: string, packageName: string) =>
    invoke<string>("get_standby_bucket", { serial, packageName }),
  setStandbyBucket: (serial: string, packageName: string, bucket: string) =>
    invoke<CommandResult>("set_standby_bucket", { serial, packageName, bucket }),
  getDevOptions: (serial: string) =>
    invoke<DevOptionsState>("get_dev_options", { serial }),
  setAnimationScales: (serial: string, scale: number) =>
    invoke<CommandResult>("set_animation_scales", { serial, scale }),
  setDarkMode: (serial: string, mode: string) =>
    invoke<CommandResult>("set_dark_mode", { serial, mode }),
  setFontScale: (serial: string, scale: number) =>
    invoke<CommandResult>("set_font_scale", { serial, scale }),
  setDevToggle: (serial: string, key: string, enabled: boolean) =>
    invoke<CommandResult>("set_dev_toggle", { serial, key, enabled }),

  // Bundled PaddleOCR / RapidOCR (ONNX)
  getOcrStatus: () => invoke<OcrStatus>("get_ocr_status"),
  runOcrOnSnapshot: (imageDataUrl: string, model?: "latin" | "vietnamese") =>
    invoke<OcrDetectionResult>("run_ocr_on_snapshot", {
      imageDataUrl,
      model: model ?? "latin",
    }),

  // Events
  onDevicesChanged: (cb: (devices: DeviceInfo[]) => void): Promise<UnlistenFn> =>
    listen<DeviceInfo[]>("devices-changed", (e) => cb(e.payload)),
  onWifiPairingEvent: (cb: (evt: WifiPairingEvent) => void): Promise<UnlistenFn> =>
    listen<WifiPairingEvent>("wifi-pairing-event", (e) => cb(e.payload)),
  onMacroPlaybackEvent: (
    cb: (evt: MacroPlaybackEvent) => void,
  ): Promise<UnlistenFn> =>
    listen<MacroPlaybackEvent>("macro-playback-event", (e) => cb(e.payload)),
  onRnLogEvent: (cb: (entry: RnLogEntry) => void): Promise<UnlistenFn> =>
    listen<RnLogEntry>("rn-log-event", (e) => cb(e.payload)),
  onRnNetworkEvent: (cb: (entry: RnNetworkEntry) => void): Promise<UnlistenFn> =>
    listen<RnNetworkEntry>("rn-network-event", (e) => cb(e.payload)),
  onLogcatEvent: (cb: (entry: LogcatEntry) => void): Promise<UnlistenFn> =>
    listen<LogcatEntry>("logcat-event", (e) => cb(e.payload)),
  onProxyEntryEvent: (
    cb: (entry: ProxyCaptureEntry) => void,
  ): Promise<UnlistenFn> =>
    listen<ProxyCaptureEntry>("proxy-entry-event", (e) => cb(e.payload)),
  onNetworkDropEvent: (
    cb: (evt: NetworkDropEvent) => void,
  ): Promise<UnlistenFn> =>
    listen<NetworkDropEvent>("network-drop-event", (e) => cb(e.payload)),
  onEventLogEntry: (
    cb: (entry: EventLogEntry) => void,
  ): Promise<UnlistenFn> =>
    listen<EventLogEntry>("event-log-entry", (e) => cb(e.payload)),
};
