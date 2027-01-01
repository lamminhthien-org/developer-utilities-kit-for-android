export type PerfTab = "gfx" | "exit" | "capture";

export const TRACE_DURATIONS = [5, 10, 15, 30] as const;

export const OVERDRAW_OPTIONS = [
  { value: "false", label: "Off" },
  { value: "show", label: "Show overdraw areas" },
  { value: "show_deuteranomaly", label: "Show for Deuteranomaly" },
] as const;

export const PROFILE_GPU_OPTIONS = [
  { value: "false", label: "Off" },
  { value: "visual_bars", label: "On screen as bars" },
  { value: "true", label: "In adb shell dumpsys gfxinfo" },
] as const;

export function getReasonBadgeClass(reason: string): string {
  const upper = reason.toUpperCase();
  if (upper.includes("CRASH") || upper.includes("EXCEPTION")) {
    return "bg-red-500/15 text-red-700 ring-1 ring-red-500/25 dark:text-red-400";
  }
  if (upper.includes("ANR")) {
    return "bg-orange-500/15 text-orange-700 ring-1 ring-orange-500/25 dark:text-orange-400";
  }
  if (upper.includes("LOW_MEMORY") || upper.includes("LOW MEMORY") || upper.includes("LMK")) {
    return "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-400";
  }
  if (upper.includes("EXCESSIVE_RESOURCE")) {
    return "bg-yellow-500/15 text-yellow-700 ring-1 ring-yellow-500/25 dark:text-yellow-300";
  }
  if (upper.includes("SIGNALED")) {
    return "bg-violet-500/15 text-violet-700 ring-1 ring-violet-500/25 dark:text-violet-400";
  }
  if (upper.includes("USER")) {
    return "bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/25 dark:text-sky-400";
  }
  return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

export function getBucketBarColor(rangeMs: string): string {
  const num = parseFloat(rangeMs.replace(/ms$/i, ""));
  if (Number.isNaN(num)) return "bg-emerald-500";
  if (num <= 16) return "bg-emerald-500";
  if (num <= 32) return "bg-amber-500";
  return "bg-red-500";
}

export function formatMs(val: number | null): string {
  if (val === null || val === undefined) return "—";
  return `${Number.isInteger(val) ? val : val.toFixed(1)} ms`;
}
