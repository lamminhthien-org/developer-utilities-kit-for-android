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
// Network & GPS
// ============================================================

export interface NetworkState {
  wifiEnabled: boolean | null;
  dataEnabled: boolean | null;
  airplaneMode: boolean | null;
  httpProxy: string | null;
}

export interface GpsLocation {
  lat: number;
  lng: number;
  altitude: number | null;
  method: "auto" | "emu" | "broadcast";
}

export interface NetworkThrottleStatus {
  isEmulator: boolean;
  supported: boolean;
  downloadBps: number | null;
  uploadBps: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  speedPreset: string | null;
  delayPreset: string | null;
  rawOutput: string;
}

export interface NetworkDropConfig {
  serial: string;
  mode: "airplane" | "wifi" | "data";
  dropDurationMs: number;
  cycles: number;
  reconnectGapMs: number;
}

export interface NetworkDropEvent {
  stage:
    | "dropping"
    | "reconnecting"
    | "waiting"
    | "completed"
    | "cancelled"
    | "error"
    | string;
  mode: string;
  currentCycle: number;
  totalCycles: number;
  remainingMs: number;
  message: string;
}

// ============================================================
// Macro Engine
// ============================================================

export type MacroAction =
  | { type: "tap"; x: number; y: number; delay_ms: number }
  | {
      type: "swipe";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      duration_ms: number;
      delay_ms: number;
    }
  | { type: "sleep"; duration_ms: number }
  | { type: "text"; value: string; delay_ms: number }
  | { type: "keyevent"; keycode: number; label: string | null; delay_ms: number };

export interface MacroScript {
  id: string;
  name: string;
  description: string | null;
  screenWidth: number | null;
  screenHeight: number | null;
  createdAt: string;
  actions: MacroAction[];
}

export interface MacroPlaybackConfig {
  serial: string;
  script: MacroScript;
  loops: number;
  speed: number;
}

export interface MacroPlaybackEvent {
  status: "playing" | "step" | "completed" | "stopped" | "error" | string;
  currentLoop: number;
  totalLoops: number;
  currentStep: number;
  totalSteps: number;
  message: string;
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
// React Native / Metro Debug
// ============================================================

export interface RnLogEntry {
  id: string;
  timestamp: string;
  level: "V" | "D" | "I" | "W" | "E" | "F" | string;
  tag: string;
  pid: string | null;
  message: string;
}

export interface RnNetworkEntry {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  status: number | null;
  durationMs: number | null;
  source: string;
  detail: string | null;
}

export interface MetroStatus {
  port: number;
  running: boolean;
  message: string;
}

// ============================================================
// Device Monitor & Logcat / Shell
// ============================================================

export interface ProcessMetric {
  pid: number;
  user: string;
  cpuPercent: number;
  memPercent: number;
  resMb: number;
  name: string;
}

export interface AppResourceMetric {
  packageName: string;
  pids: number[];
  running: boolean;
  cpuPercent: number;
  pssMb: number;
  rssMb: number;
  javaHeapMb: number | null;
  nativeHeapMb: number | null;
}

export interface DeviceMetrics {
  serial: string;
  timestampMs: number;
  cpuPercent: number;
  cpuCores: number;
  loadAvg: string | null;
  ramTotalMb: number;
  ramUsedMb: number;
  ramAvailableMb: number;
  ramPercent: number;
  swapTotalMb: number;
  swapUsedMb: number;
  topProcesses: ProcessMetric[];
  appMetric: AppResourceMetric | null;
}

export interface LogcatEntry {
  id: string;
  timestamp: string;
  level: "V" | "D" | "I" | "W" | "E" | "F" | string;
  tag: string;
  pid: string | null;
  message: string;
  isCrash: boolean;
}

export interface LogcatConfig {
  serial: string;
  packageName: string | null;
  buffer: "all" | "main" | "crash" | "system" | "events";
  search: string | null;
  crashesOnly: boolean;
}

export interface ProxyStatus {
  running: boolean;
  port: number;
  bindAddr: string;
  lanIp: string;
  startedAt: string | null;
  capturedCount: number;
}

export interface ExternalProxyTools {
  mitmproxyInstalled: boolean;
  mitmdumpPath: string | null;
  mitmproxyCertPath: string | null;
  proxymanInstalled: boolean;
  charlesInstalled: boolean;
  mitmproxyRunning: boolean;
  mitmproxyPort: number | null;
}

export interface ProxyCaptureEntry {
  id: string;
  timestamp: string;
  protocol: "http" | "https" | string;
  method: string;
  host: string;
  port: number;
  path: string;
  url: string;
  status: number | null;
  durationMs: number | null;
  bytesSent: number;
  bytesReceived: number;
  contentType: string | null;
  encrypted: boolean;
  error: string | null;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  requestBodyPreview: string | null;
  responseBodyPreview: string | null;
  bodyTruncated: boolean;
}

// ============================================================
// Event Log & ADB Command Log
// ============================================================

export interface EventLogEntry {
  id: string;
  timestamp: string;
  category: "adb" | "emulator" | "scrcpy" | "app" | "system" | string;
  action: string;
  serial: string | null;
  command: string;
  args: string[];
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
  exitCode: number | null;
  success: boolean;
  durationMs: number;
  meta: string | null;
}

export interface EventLogFileInfo {
  filename: string;
  date: string;
  sizeBytes: number;
}

export interface EventLogStats {
  logDir: string;
  totalBytes: number;
  maxBytes: number;
  retentionDays: number;
  fileCount: number;
  memoryEntryCount: number;
  oldestDate: string | null;
  newestDate: string | null;
  files: EventLogFileInfo[];
}

export interface EventLogExportResult {
  path: string;
  entryCount: number;
  rawBytes: number;
  compressedBytes: number;
}

// ============================================================
// Deep Link & Intent Tester
// ============================================================

export interface IntentExtra {
  key: string;
  kind: "string" | "bool" | "int" | "long" | "float" | string;
  value: string;
}

export interface IntentRequest {
  mode: "deeplink" | "activity" | "broadcast" | string;
  uri: string | null;
  action: string | null;
  component: string | null;
  package: string | null;
  categories: string[];
  extras: IntentExtra[];
  flags: string | null;
  wait: boolean;
}

export interface IntentExecResult {
  success: boolean;
  builtCommand: string;
  launchState: string | null;
  totalTimeMs: number | null;
  waitTimeMs: number | null;
  activity: string | null;
  stdout: string;
  stderr: string;
  message: string;
}

export interface AppLinkDomain {
  domain: string;
  status: string;
}

export interface AppLinkInfo {
  packageName: string;
  verificationState: string | null;
  domains: AppLinkDomain[];
  raw: string;
}

export interface TopActivityInfo {
  packageName: string | null;
  activity: string | null;
  raw: string;
}

// ============================================================
// UI Layout & Hierarchy Inspector
// ============================================================

export interface UiBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface UiNode {
  id: string;
  index: number;
  text: string;
  resourceId: string;
  className: string;
  packageName: string;
  contentDesc: string;
  boundsRaw: string;
  bounds: UiBounds | null;
  clickable: boolean;
  enabled: boolean;
  focusable: boolean;
  focused: boolean;
  scrollable: boolean;
  selected: boolean;
  checked: boolean;
  checkable: boolean;
  password: boolean;
  children: UiNode[];
}

export interface UiSnapshot {
  capturedAt: string;
  screenDataUrl: string;
  screenWidth: number;
  screenHeight: number;
  nodeCount: number;
  root: UiNode | null;
  rawXml: string;
}

export interface UiDebugFlags {
  layoutBounds: boolean;
  overdraw: "false" | "show" | "show_deuteranomaly" | string;
}

export interface OcrTextBox {
  id: string;
  text: string;
  confidence: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  normX: number;
  normY: number;
}

export interface OcrDetectionResult {
  boxes: OcrTextBox[];
  width: number;
  height: number;
  elapsedMs: number;
  modelId: "latin" | "vietnamese" | string;
  modelName: string;
}

export interface OcrModelInfo {
  id: "latin" | "vietnamese" | string;
  label: string;
  ready: boolean;
  loaded: boolean;
  recSizeBytes: number;
}

export interface OcrStatus {
  ready: boolean;
  loaded: boolean;
  modelName: string;
  modelDir: string | null;
  detSizeBytes: number;
  recSizeBytes: number;
  models: OcrModelInfo[];
  message: string;
}

export interface InputMappingEntry {
  id: string;
  label: string;
  source: "ocr" | "manual";
  x: number;
  y: number;
  normX: number;
  normY: number;
  screenWidth: number;
  screenHeight: number;
  confidence?: number;
}

// ============================================================
// App Permissions & AppOps
// ============================================================

export interface PermissionEntry {
  name: string;
  shortName: string;
  kind: "runtime" | "install" | string;
  granted: boolean;
  flags: string;
}

export interface AppOpEntry {
  op: string;
  mode: string;
  time: string | null;
  rejectTime: string | null;
  raw: string;
}

export interface AppPermissionsSnapshot {
  packageName: string;
  permissions: PermissionEntry[];
  appOps: AppOpEntry[];
}

// ============================================================
// Device File Explorer & App Sandbox
// ============================================================

export interface DeviceFileEntry {
  name: string;
  path: string;
  isDir: boolean;
  isSymlink: boolean;
  sizeBytes: number | null;
  permissions: string;
  modified: string;
}

export interface FileListResult {
  path: string;
  packageName: string | null;
  entries: DeviceFileEntry[];
  error: string | null;
  notDebuggable: boolean;
}

export interface FilePreviewResult {
  path: string;
  content: string;
  truncated: boolean;
  isBinary: boolean;
  sizeBytes: number;
}

// ============================================================
// Performance, Jank & Exit-Info Profiler
// ============================================================

export interface AppExitReason {
  pid: number | null;
  process: string;
  timestamp: string;
  reason: string;
  subreason: string | null;
  status: number | null;
  importance: string | null;
  pss: string | null;
  rss: string | null;
  description: string | null;
  raw: string;
}

export interface GfxFrameBucket {
  rangeMs: string;
  count: number;
}

export interface GfxInfoSummary {
  packageName: string;
  totalFrames: number;
  jankyFrames: number;
  jankyPercent: number;
  p50Ms: number | null;
  p90Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  histogram: GfxFrameBucket[];
  rawSummary: string;
}

export interface PerfRenderFlags {
  overdraw: string;
  profileMode: string;
}

// ============================================================
// Power, Doze & Dev Options Simulator
// ============================================================

export interface BatteryStatus {
  level: number | null;
  scale: number | null;
  status: string | null;
  health: string | null;
  temperatureC: number | null;
  acPowered: boolean;
  usbPowered: boolean;
  wirelessPowered: boolean;
  raw: string;
}

export interface DozeStatus {
  deepState: string;
  lightState: string;
  raw: string;
}

export interface DevOptionsState {
  windowAnimationScale: number | null;
  transitionAnimationScale: number | null;
  animatorDurationScale: number | null;
  darkMode: "yes" | "no" | "auto" | "unknown" | string;
  fontScale: number | null;
  showTouches: boolean;
  pointerLocation: boolean;
  stayAwake: boolean;
}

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
