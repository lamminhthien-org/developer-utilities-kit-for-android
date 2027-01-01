import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppExitReason,
  AppLinkInfo,
  AppPermissionsSnapshot,
  BatteryStatus,
  CommandResult,
  DevOptionsState,
  DeviceInfo,
  DozeStatus,
  EventLogEntry,
  FileListResult,
  FilePreviewResult,
  GfxInfoSummary,
  IntentExecResult,
  IntentRequest,
  LogcatEntry,
  MacroAction,
  MacroPlaybackConfig,
  MacroPlaybackEvent,
  MacroScript,
  NetworkDropEvent,
  OcrDetectionResult,
  OcrStatus,
  PerfRenderFlags,
  ProxyCaptureEntry,
  RnLogEntry,
  RnNetworkEntry,
  TopActivityInfo,
  UiDebugFlags,
  UiSnapshot,
  WifiPairingEvent,
} from "../types";

export const toolsApi = {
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
