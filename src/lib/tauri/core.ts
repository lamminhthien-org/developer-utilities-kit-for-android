import { invoke } from "@tauri-apps/api/core";
import type {
  AppPackage,
  AvdInfo,
  CommandResult,
  DeviceInfo,
  DisplayInfo,
  EnvStatus,
  MdnsService,
  ScreenPreview,
  ScreenSimApplyResult,
  ScreenSimState,
  ScrcpyConfig,
  ScrcpySession,
  TroubleshootReport,
  WifiQrPayload,
} from "../types";

export const coreApi = {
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
};
