export interface ShellEntry {
  id: string;
  command: string;
  output: string;
  stderr: string;
  success: boolean;
  timestamp: string;
}

export type LevelFilter = "ALL" | "V" | "D" | "I" | "W" | "E" | "F";

export type LogcatBuffer = "all" | "main" | "crash" | "system" | "events";

export interface SelectionMenuState {
  text: string;
  top: number;
  left: number;
  placeBelow: boolean;
}

export const QUICK_COMMANDS = [
  "getprop ro.build.version.release",
  "wm size",
  "df -h",
  "ps -A | head -n 25",
  "pm list packages -3",
  "ip addr show wlan0",
  "logcat -b crash -d -v time",
];

export const MAX_LOGCAT = 2500;

export const LEVEL_BADGE: Record<string, string> = {
  V: "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  D: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  I: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  W: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  E: "bg-red-500/15 text-red-700 dark:text-red-400",
  F: "bg-rose-600/25 text-rose-700 dark:text-rose-300",
};

export const LEVEL_RANK: Record<string, number> = {
  V: 0,
  D: 1,
  I: 2,
  W: 3,
  E: 4,
  F: 5,
};

export const LEVEL_META: Record<
  LevelFilter,
  { label: string; description: string; activeClass: string }
> = {
  ALL: {
    label: "All",
    description: "Show logs from every severity level",
    activeClass: "bg-emerald-500 text-white",
  },
  V: {
    label: "Verbose",
    description: "Verbose (V) — Most detailed tracing used during development",
    activeClass: "bg-zinc-600 text-white dark:bg-zinc-500",
  },
  D: {
    label: "Debug",
    description: "Debug (D) — Diagnostic details and state transitions",
    activeClass: "bg-sky-500 text-white",
  },
  I: {
    label: "Info",
    description: "Info (I) — Normal lifecycle events and milestones",
    activeClass: "bg-emerald-500 text-white",
  },
  W: {
    label: "Warn",
    description: "Warning (W) — Unexpected event, app continues normally",
    activeClass: "bg-amber-500 text-white",
  },
  E: {
    label: "Error",
    description: "Error (E) — Operation failure or exception",
    activeClass: "bg-red-500 text-white",
  },
  F: {
    label: "Fatal",
    description: "Fatal (F) — Critical / assert-level crash condition",
    activeClass: "bg-rose-600 text-white",
  },
};
