export type DebugTab = "console" | "network";
export type LogLevelFilter = "ALL" | "I" | "W" | "E";

export const MAX_LOGS = 2000;
export const MAX_NETWORK = 500;

export const LEVEL_STYLES: Record<string, string> = {
  V: "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  D: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  I: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  W: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  E: "bg-red-500/15 text-red-700 dark:text-red-400",
  F: "bg-rose-600/20 text-rose-700 dark:text-rose-400",
};

export const LEVEL_META: Record<
  string,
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
    activeClass: "bg-zinc-600 text-white",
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
    description: "Error / Fatal (E/F) — Operation failure, exception, or crash",
    activeClass: "bg-red-500 text-white",
  },
  F: {
    label: "Fatal",
    description: "Fatal (F) — Critical / assert-level crash condition",
    activeClass: "bg-rose-600 text-white",
  },
};

export const ROW_TEXT_COLOR: Record<string, string> = {
  W: "text-amber-800 dark:text-amber-300",
  E: "text-red-700 dark:text-red-300",
  F: "text-rose-800 dark:text-rose-300",
};

export function methodBadgeClass(method: string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
    case "POST":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-400";
    case "PUT":
    case "PATCH":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
    case "DELETE":
      return "bg-red-500/15 text-red-700 dark:text-red-400";
    default:
      return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
  }
}

export function statusBadgeClass(status: number | null): string {
  if (status === null) {
    return "bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400";
  }
  if (status >= 200 && status < 300) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  }
  if (status >= 300 && status < 400) {
    return "bg-sky-500/15 text-sky-700 dark:text-sky-400";
  }
  if (status >= 400 && status < 500) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  }
  return "bg-red-500/15 text-red-700 dark:text-red-400";
}
