export type CategoryFilter = "all" | "adb" | "emulator" | "app" | "system";
export type StatusFilter = "all" | "ok" | "error";

export const CATEGORY_BADGE: Record<string, string> = {
  adb: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  emulator: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  scrcpy: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  app: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  system: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}
