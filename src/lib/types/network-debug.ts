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
