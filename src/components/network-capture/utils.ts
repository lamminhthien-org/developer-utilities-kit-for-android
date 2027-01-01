export const NETWORK_SECURITY_CONFIG_SNIPPET = `<!-- res/xml/network_security_config.xml (debug builds only) -->
<network-security-config>
  <debug-overrides>
    <trust-anchors>
      <certificates src="user" />
      <certificates src="system" />
    </trust-anchors>
  </debug-overrides>
</network-security-config>`;

export type ProtocolFilter = "all" | "http" | "https";
export type QuickFilter = "all" | "GET" | "POST" | "CONNECT" | "2xx" | "err";
export type DetailTab = "overview" | "request" | "response";
export type CaptureEngine = "builtin" | "mitmproxy";

export const DEFAULT_PORTS: Record<CaptureEngine, number> = {
  builtin: 8899,
  mitmproxy: 8080,
};

export interface CaptureStats {
  total: number;
  httpCount: number;
  httpsCount: number;
  totalBytes: number;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function statusBadgeClass(status: number | null, error: string | null): string {
  if (error || (status !== null && status >= 400)) {
    return "bg-rose-500/15 text-rose-700 dark:text-rose-400";
  }
  if (status !== null && status >= 300) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  }
  if (status !== null && status >= 200) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  }
  return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

export function prettyBody(raw: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
}
