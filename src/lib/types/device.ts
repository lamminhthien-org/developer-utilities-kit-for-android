// ============================================================
// Environment Check
// ============================================================

export interface InstallHint {
  label: string;
  command: string;
  manager: string;
}

export interface ToolStatus {
  name: string;
  installed: boolean;
  version: string | null;
  path: string | null;
  installHints: InstallHint[];
}

export interface EnvStatus {
  os: string;
  arch: string;
  adb: ToolStatus;
  scrcpy: ToolStatus;
  appBinDir: string;
  ready: boolean;
}

// ============================================================
// Device Models
// ============================================================

export interface DeviceInfo {
  serial: string;
  state: string;
  transport: "usb" | "wifi" | "emulator" | string;
  model: string | null;
  manufacturer: string | null;
  androidVersion: string | null;
  sdkInt: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  resolution: string | null;
  density: number | null;
  ipAddress: string | null;
}

export interface DisplayInfo {
  physicalSize: string | null;
  overrideSize: string | null;
  physicalDensity: number | null;
  overrideDensity: number | null;
}

export interface CutoutOverlay {
  packageName: string;
  enabled: boolean;
  label: string;
}

export interface ScreenSimState {
  physicalSize: string | null;
  overrideSize: string | null;
  physicalDensity: number | null;
  overrideDensity: number | null;
  activeCutoutOverlay: string | null;
  availableCutouts: CutoutOverlay[];
  densityBucket: string | null;
  viewportDp: string | null;
  smallestWidthDp: number | null;
}

export interface ScreenSimApplyResult {
  success: boolean;
  resolutionApplied: boolean;
  densityApplied: boolean;
  cutoutApplied: boolean;
  cutoutWarning: string | null;
  messages: string[];
  state: ScreenSimState;
}

export interface ScreenPreview {
  dataUrl: string;
  width: number;
  height: number;
}

export interface CommandResult {
  success: boolean;
  message: string;
  stdout: string;
  stderr: string;
}

// ============================================================
// Wireless QR & mDNS
// ============================================================

export interface WifiQrPayload {
  serviceName: string;
  password: string;
  qrString: string;
  qrSvg: string;
}

export interface MdnsService {
  name: string;
  serviceType: string;
  address: string;
}

export interface WifiPairingEvent {
  stage: "waiting" | "pairing" | "connecting" | "connected" | "error" | string;
  message: string;
  address: string | null;
}

// ============================================================
// Connection Troubleshooter
// ============================================================

export interface TroubleshootCheck {
  id: string;
  title: string;
  status: "ok" | "warn" | "error" | "info" | string;
  detail: string;
  hint: string | null;
  action: "restart_adb" | "enable_tcpip" | "open_qr" | "copy_log" | string | null;
}

export interface TroubleshootReport {
  mode: "wireless" | "cable" | string;
  target: string | null;
  adbVersion: string | null;
  logPath: string | null;
  recentErrors: string[];
  mdnsServices: MdnsService[];
  tcpReachable: boolean | null;
  checks: TroubleshootCheck[];
  logTail: string[];
}

// ============================================================
// Scrcpy
// ============================================================

export interface ScrcpyConfig {
  serial: string;
  maxSize: number | null;
  maxFps: number | null;
  videoBitRate: string | null;
  noAudio: boolean;
  alwaysOnTop: boolean;
  turnScreenOff: boolean;
  stayAwake: boolean;
  showTouches: boolean;
  borderless: boolean;
  recordPath: string | null;
  windowTitle: string | null;
}

export interface ScrcpySession {
  serial: string;
  pid: number;
  args: string[];
  startedAt: string;
}

// ============================================================
// Apps
// ============================================================

export interface AppPackage {
  packageName: string;
  isSystem: boolean;
  apkPath: string | null;
}

// ============================================================
// Emulator / AVD
// ============================================================

export interface AvdInfo {
  name: string;
  displayName: string | null;
  target: string | null;
  deviceName: string | null;
  ramMb: number | null;
  diskSizeBytes: number | null;
  path: string;
}

// ============================================================
// App Navigation
// ============================================================

export type AppPage =
  | "setup"
  | "devices"
  | "control"
  | "screen-sim"
  | "apps"
  | "permissions"
  | "ui-inspector"
  | "intent-tester"
  | "files"
  | "monitor"
  | "perf-profiler"
  | "power-dev"
  | "shell-logs"
  | "event-log"
  | "network-gps"
  | "network-capture"
  | "rn-debug"
  | "macros";
