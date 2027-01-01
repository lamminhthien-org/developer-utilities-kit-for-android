import type { BatteryStatus } from "../../lib/types";

export const BATTERY_PRESETS = [5, 15, 50, 100];

export const ANIM_PRESETS = [
  { label: "0x Off", value: 0 },
  { label: "0.5x", value: 0.5 },
  { label: "1x", value: 1 },
  { label: "2x", value: 2 },
  { label: "5x", value: 5 },
];

export const STANDBY_BUCKETS = [
  { value: "active", label: "Active" },
  { value: "working_set", label: "Working Set" },
  { value: "frequent", label: "Frequent" },
  { value: "rare", label: "Rare" },
  { value: "restricted", label: "Restricted" },
] as const;

export const BUCKET_BADGE: Record<string, string> = {
  exempted:
    "bg-sky-500/15 text-sky-700 ring-sky-500/30 dark:text-sky-300",
  active:
    "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  working_set:
    "bg-teal-500/15 text-teal-700 ring-teal-500/30 dark:text-teal-300",
  frequent:
    "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
  rare: "bg-orange-500/15 text-orange-700 ring-orange-500/30 dark:text-orange-300",
  restricted:
    "bg-red-500/15 text-red-700 ring-red-500/30 dark:text-red-300",
  never:
    "bg-zinc-200 text-zinc-700 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700",
};

export function dozeBadgeClass(state: string): string {
  const upper = state.toUpperCase();
  if (upper.includes("IDLE") && !upper.includes("MAINTENANCE")) {
    return "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300";
  }
  if (upper === "ACTIVE") {
    return "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300";
  }
  if (upper === "UNKNOWN") {
    return "bg-zinc-200 text-zinc-600 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700";
  }
  return "bg-sky-500/15 text-sky-700 ring-sky-500/30 dark:text-sky-300";
}

export function powerSourceLabel(battery: BatteryStatus | null): string {
  if (!battery) return "—";
  const sources: string[] = [];
  if (battery.acPowered) sources.push("AC");
  if (battery.usbPowered) sources.push("USB");
  if (battery.wirelessPowered) sources.push("Wireless");
  return sources.length > 0 ? sources.join(" + ") : "Unplugged";
}
