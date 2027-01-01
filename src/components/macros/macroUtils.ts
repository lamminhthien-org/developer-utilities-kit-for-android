import type { MacroAction, MacroScript } from "../../lib/types";

export const PAUSE_PRESETS = [100, 250, 500, 1000, 2000];

export const KEY_PRESETS = [
  { label: "Back", code: 4 },
  { label: "Home", code: 3 },
  { label: "Recents", code: 187 },
  { label: "Enter", code: 66 },
];

export const SPAM_PRESETS = [
  { label: "2x / 1s", count: 2, windowMs: 1000, desc: "Double click" },
  { label: "2x / 300ms", count: 2, windowMs: 300, desc: "Fast double" },
  { label: "3x / 600ms", count: 3, windowMs: 600, desc: "Triple tap" },
  { label: "5x / 500ms", count: 5, windowMs: 500, desc: "Order burst" },
];

export function escapeShellText(input: string): string {
  return input
    .replace(/ /g, "%s")
    .replace(/([\\'"`$&;|()<>!#*?[\]~{}])/g, "\\$1");
}

export function actionToAdbCommand(action: MacroAction): string {
  switch (action.type) {
    case "tap":
      return `adb shell input tap ${action.x} ${action.y}`;
    case "swipe":
      return `adb shell input swipe ${action.x1} ${action.y1} ${action.x2} ${action.y2} ${action.duration_ms}`;
    case "sleep":
      return `sleep ${(action.duration_ms / 1000).toFixed(3).replace(/\.?0+$/, "") || "0"}  # ${action.duration_ms}ms`;
    case "text":
      return `adb shell input text ${escapeShellText(action.value)}`;
    case "keyevent":
      return `adb shell input keyevent ${action.keycode}${action.label ? `  # ${action.label}` : ""}`;
  }
}

export function buildShellScript(script: MacroScript): string {
  const lines = [
    `# Macro: ${script.name}`,
    `# Resolution: ${script.screenWidth ?? 1080}x${script.screenHeight ?? 2400}`,
    `# Steps: ${script.actions.length}`,
    "",
  ];
  for (const action of script.actions) {
    if (action.type !== "sleep" && action.delay_ms > 0) {
      lines.push(
        `sleep ${(action.delay_ms / 1000).toFixed(3).replace(/\.?0+$/, "") || "0"}  # wait ${action.delay_ms}ms`,
      );
    }
    lines.push(actionToAdbCommand(action));
  }
  return lines.join("\n");
}

export function estimateDurationMs(
  actions: MacroAction[],
  speed: number,
): number {
  const raw = actions.reduce((sum, a) => {
    if (a.type === "sleep") return sum + a.duration_ms;
    if (a.type === "swipe") return sum + a.delay_ms + a.duration_ms;
    return sum + a.delay_ms;
  }, 0);
  return Math.round(raw / Math.max(0.25, speed));
}
