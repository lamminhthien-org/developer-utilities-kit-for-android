import {
  CUTOUT_OVERLAY_OPTIONS,
  type DeviceBrand,
  type NotchType,
} from "../../data/deviceScreens";

export type BrandFilter = "All" | DeviceBrand | "Custom";

export function CutoutGraphic({
  notchType,
  compact = false,
}: {
  notchType: NotchType;
  compact?: boolean;
}) {
  if (notchType === "none") return null;

  if (notchType === "punch_hole") {
    return (
      <div
        className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-1.5" : "h-3 w-3"
        }`}
      />
    );
  }

  if (notchType === "punch_hole_left") {
    return (
      <div
        className={`absolute left-2 top-1.5 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-1.5" : "h-3 w-3"
        }`}
      />
    );
  }

  if (notchType === "waterdrop") {
    return (
      <div
        className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-b-full bg-zinc-950 ${
          compact ? "h-2 w-2.5" : "h-4 w-5"
        }`}
      />
    );
  }

  if (notchType === "tall_notch") {
    return (
      <div
        className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-b-lg bg-zinc-950 ${
          compact ? "h-2 w-5" : "h-5 w-16"
        }`}
      />
    );
  }

  if (notchType === "pill") {
    return (
      <div
        className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-3.5" : "h-3 w-9"
        }`}
      />
    );
  }

  if (notchType === "double") {
    return (
      <>
        <div
          className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-b-md bg-zinc-950 ${
            compact ? "h-1.5 w-4" : "h-3.5 w-14"
          }`}
        />
        <div
          className={`absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-md bg-zinc-950 ${
            compact ? "h-1.5 w-4" : "h-3.5 w-14"
          }`}
        />
      </>
    );
  }

  // waterfall
  return (
    <>
      <div
        className={`absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-500/25 to-transparent ${
          compact ? "w-1" : "w-2.5"
        }`}
      />
      <div
        className={`absolute inset-y-0 right-0 bg-gradient-to-l from-emerald-500/25 to-transparent ${
          compact ? "w-1" : "w-2.5"
        }`}
      />
      <div
        className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-zinc-950 ring-1 ring-zinc-700/80 ${
          compact ? "h-1.5 w-1.5" : "h-3 w-3"
        }`}
      />
    </>
  );
}

export function NotchBadge({ notchType }: { notchType: NotchType }) {
  const styles: Record<NotchType, string> = {
    none: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
    punch_hole: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    punch_hole_left: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    waterdrop: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    tall_notch: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
    pill: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    double: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    waterfall: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  };
  const label: Record<NotchType, string> = {
    none: "No Cutout",
    punch_hole: "Punch-Hole",
    punch_hole_left: "Corner Hole",
    waterdrop: "Waterdrop",
    tall_notch: "Tall Notch",
    pill: "Pill",
    double: "Double",
    waterfall: "Waterfall",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ${styles[notchType]}`}
    >
      {label[notchType]}
    </span>
  );
}

export function cutoutShortLabel(pkg: string | null): string {
  if (!pkg) return "Default / None";
  const found = CUTOUT_OVERLAY_OPTIONS.find((o) => o.packageName === pkg);
  if (found) return found.label;
  return pkg.split(".").pop() ?? pkg;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}
