export type ExplorerMode = "device" | "sandbox";

export const DEVICE_SHORTCUTS: Array<{ label: string; path: string }> = [
  { label: "/sdcard", path: "/sdcard" },
  { label: "Download", path: "/sdcard/Download" },
  { label: "DCIM", path: "/sdcard/DCIM" },
  { label: "Documents", path: "/sdcard/Documents" },
  { label: "/data/local/tmp", path: "/data/local/tmp" },
];

export const SANDBOX_SHORTCUTS: Array<{ label: string; path: string }> = [
  { label: ". (root)", path: "." },
  { label: "shared_prefs", path: "shared_prefs" },
  { label: "databases", path: "databases" },
  { label: "files", path: "files" },
  { label: "cache", path: "cache" },
];

export const DEFAULT_PREVIEW_MAX_BYTES = 256 * 1024;

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getParentPath(currentPath: string, mode: ExplorerMode): string {
  const trimmed = currentPath.trim();
  if (mode === "sandbox") {
    if (!trimmed || trimmed === "." || trimmed === "./") return ".";
    const clean = trimmed.replace(/\/+$/, "");
    const idx = clean.lastIndexOf("/");
    if (idx <= 0) return clean.startsWith("/") ? "/" : ".";
    return clean.slice(0, idx);
  }
  if (!trimmed || trimmed === "/") return "/";
  const clean = trimmed.replace(/\/+$/, "");
  const idx = clean.lastIndexOf("/");
  if (idx <= 0) return "/";
  return clean.slice(0, idx);
}

export function getBreadcrumbs(
  currentPath: string,
  mode: ExplorerMode,
): Array<{ label: string; path: string }> {
  if (mode === "sandbox") {
    const trimmed = currentPath.trim().replace(/^\/+|\/+$/g, "");
    const crumbs: Array<{ label: string; path: string }> = [
      { label: "app root", path: "." },
    ];
    if (!trimmed || trimmed === ".") return crumbs;
    const parts = trimmed.split("/").filter((p) => p && p !== ".");
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      crumbs.push({ label: part, path: acc });
    }
    return crumbs;
  }

  const parts = currentPath.split("/").filter(Boolean);
  const crumbs: Array<{ label: string; path: string }> = [
    { label: "/", path: "/" },
  ];
  let acc = "";
  for (const part of parts) {
    acc = `${acc}/${part}`;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

export function detectFileKind(name: string): "xml" | "json" | "text" | "other" {
  const lower = name.toLowerCase();
  if (lower.endsWith(".xml") || lower.endsWith(".html") || lower.endsWith(".svg")) {
    return "xml";
  }
  if (lower.endsWith(".json") || lower.endsWith(".jsonl")) {
    return "json";
  }
  if (
    lower.endsWith(".txt") ||
    lower.endsWith(".log") ||
    lower.endsWith(".properties") ||
    lower.endsWith(".conf") ||
    lower.endsWith(".cfg") ||
    lower.endsWith(".ini") ||
    lower.endsWith(".csv") ||
    lower.endsWith(".md") ||
    lower.endsWith(".sh")
  ) {
    return "text";
  }
  return "other";
}

export function formatPreviewContent(name: string, content: string): string {
  if (name.toLowerCase().endsWith(".json")) {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content;
    }
  }
  return content;
}
