export type TabKey = "permissions" | "appops";
export type PermFilter = "all" | "runtime" | "granted" | "denied";

export const APP_OP_MODES = ["allow", "ignore", "deny", "default", "foreground"] as const;
export type AppOpMode = (typeof APP_OP_MODES)[number];

export const MODE_BADGE: Record<string, string> = {
  allow: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  foreground: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  ignore: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  deny: "bg-red-500/15 text-red-700 dark:text-red-400",
  default: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export interface QaPreset {
  label: string;
  op: string;
  mode: AppOpMode;
  description: string;
}

export const QA_PRESETS: QaPreset[] = [
  {
    label: "Deny Bg Location",
    op: "ACCESS_BACKGROUND_LOCATION",
    mode: "deny",
    description: "Deny background location access",
  },
  {
    label: "Allow Overlay",
    op: "SYSTEM_ALERT_WINDOW",
    mode: "allow",
    description: "Allow draw over other apps",
  },
  {
    label: "Allow Mock Location",
    op: "MOCK_LOCATION",
    mode: "allow",
    description: "Allow app to provide mock GPS locations",
  },
  {
    label: "Deny Notifications",
    op: "POST_NOTIFICATIONS",
    mode: "deny",
    description: "Block posting notifications",
  },
  {
    label: "Allow Background",
    op: "RUN_IN_BACKGROUND",
    mode: "allow",
    description: "Allow unrestricted background execution",
  },
];
