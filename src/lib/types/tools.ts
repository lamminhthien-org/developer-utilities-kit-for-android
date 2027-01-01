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
