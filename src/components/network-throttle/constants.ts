import type { NetworkDropConfig } from "../../lib/types";

export const SPEED_PRESETS = [
  { id: "full", label: "Full", detail: "No limit" },
  { id: "lte", label: "LTE", detail: "~50 Mbps" },
  { id: "hsdpa", label: "HSDPA", detail: "~14 Mbps" },
  { id: "umts", label: "3G UMTS", detail: "~384 kbps" },
  { id: "edge", label: "2G EDGE", detail: "~240 kbps" },
  { id: "gprs", label: "2G GPRS", detail: "~50 kbps" },
  { id: "gsm", label: "GSM", detail: "~14 kbps" },
];

export const DELAY_PRESETS = [
  { id: "none", label: "0 ms", detail: "No delay" },
  { id: "lte", label: "LTE", detail: "35-200 ms" },
  { id: "hsdpa", label: "HSDPA", detail: "100-500 ms" },
  { id: "umts", label: "3G UMTS", detail: "150-550 ms" },
  { id: "edge", label: "2G EDGE", detail: "300-1000 ms" },
  { id: "gprs", label: "2G GPRS", detail: "150-550 ms" },
];

export const DROP_MODES: Array<{
  id: NetworkDropConfig["mode"];
  label: string;
  desc: string;
}> = [
  { id: "airplane", label: "Airplane Mode", desc: "Drops Wi-Fi & mobile data" },
  { id: "wifi", label: "Wi-Fi Only", desc: "Toggles svc wifi off/on" },
  { id: "data", label: "Mobile Data", desc: "Toggles svc data off/on" },
];

export const QUICK_DROP_SECONDS = [1, 2, 3, 5, 10];

export function formatBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return "—";
  if (bps === 0) return "Unlimited";
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(0)} kbps`;
  return `${bps} bps`;
}

export function formatLatency(
  minMs: number | null | undefined,
  maxMs: number | null | undefined,
): string {
  if (minMs === null || minMs === undefined) return "—";
  if (minMs === 0 && (!maxMs || maxMs === 0)) return "0 ms";
  if (maxMs && maxMs !== minMs) return `${minMs}–${maxMs} ms`;
  return `${minMs} ms`;
}
