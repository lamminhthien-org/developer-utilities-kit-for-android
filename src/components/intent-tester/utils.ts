import type { IntentRequest } from "../../lib/types";

export type TesterTab = "deeplink" | "builder" | "applinks";
export type ExtraKind = "string" | "bool" | "int" | "long" | "float";

export interface SavedIntentItem {
  id: string;
  label: string;
  request: IntentRequest;
  timestamp: string;
  command?: string;
  success?: boolean;
}

export const HISTORY_STORAGE_KEY = "adb-toolkit-intent-history-v1";
export const PRESETS_STORAGE_KEY = "adb-toolkit-intent-presets-v1";
export const MAX_HISTORY = 40;

export const COMMON_ACTIONS = [
  "android.intent.action.VIEW",
  "android.intent.action.MAIN",
  "android.intent.action.SEND",
  "android.intent.action.DIAL",
  "android.settings.APPLICATION_DETAILS_SETTINGS",
];

export function shellQuote(value: string): string {
  if (value.length > 0 && /^[A-Za-z0-9_\-./:=+]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function buildPreviewCommand(req: IntentRequest, serial: string | null): string {
  const prefix = serial ? `adb -s ${shellQuote(serial)} shell` : "adb shell";
  const parts: string[] = [];
  const mode = req.mode;

  if (mode === "deeplink") {
    parts.push("am", "start");
    if (req.wait) parts.push("-W");
    const action = req.action?.trim() || "android.intent.action.VIEW";
    parts.push("-a", shellQuote(action));
    parts.push("-d", req.uri?.trim() ? shellQuote(req.uri.trim()) : "'<uri>'");
  } else if (mode === "activity") {
    parts.push("am", "start");
    if (req.wait) parts.push("-W");
    if (req.action?.trim()) parts.push("-a", shellQuote(req.action.trim()));
    if (req.uri?.trim()) parts.push("-d", shellQuote(req.uri.trim()));
  } else {
    parts.push("am", "broadcast");
    if (req.action?.trim()) parts.push("-a", shellQuote(req.action.trim()));
    if (req.uri?.trim()) parts.push("-d", shellQuote(req.uri.trim()));
  }

  if (req.component?.trim()) parts.push("-n", shellQuote(req.component.trim()));
  if (req.package?.trim()) parts.push("-p", shellQuote(req.package.trim()));

  for (const cat of req.categories) {
    if (cat.trim()) parts.push("-c", shellQuote(cat.trim()));
  }

  for (const extra of req.extras) {
    const key = extra.key.trim();
    if (!key) continue;
    const flagMap: Record<string, string> = {
      string: "--es",
      bool: "--ez",
      int: "--ei",
      long: "--el",
      float: "--ef",
    };
    const flag = flagMap[extra.kind] ?? "--es";
    parts.push(flag, shellQuote(key), shellQuote(extra.value));
  }

  if (req.flags?.trim()) {
    const tokens = req.flags.trim().split(/\s+/);
    if (tokens.length === 1 && !tokens[0].startsWith("-")) {
      parts.push("-f", shellQuote(tokens[0]));
    } else {
      for (const tok of tokens) parts.push(shellQuote(tok));
    }
  }

  return `${prefix} ${parts.join(" ")}`;
}

export function loadSavedList(key: string): SavedIntentItem[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedList(key: string, items: SavedIntentItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function statusBadgeClass(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "verified" || s === "always" || s === "approved") {
    return "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-400";
  }
  if (s === "partial" || s === "1024" || /^\d+$/.test(s)) {
    return "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-400";
  }
  if (s === "none" || s === "unverified" || s === "denied") {
    return "bg-red-500/10 text-red-700 ring-1 ring-red-500/20 dark:text-red-400";
  }
  return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}
