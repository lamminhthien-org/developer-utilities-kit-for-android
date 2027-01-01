import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileKey2,
  Info,
  Loader2,
  Wifi,
  X,
} from "lucide-react";
import type { ExternalProxyTools, ProxyStatus } from "../../lib/types";
import { NETWORK_SECURITY_CONFIG_SNIPPET } from "./utils";

interface ProxyControlsPanelProps {
  activeSerial: string | null;
  status: ProxyStatus | null;
  extTools: ExternalProxyTools | null;
  activePort: number;
  deviceProxy: string | null;
  deviceProxyBusy: boolean;
  certBusy: boolean;
  isCapturing: boolean;
  recommendedTarget: string;
  showGuide: boolean;
  copiedSnippet: boolean;
  onApplyDeviceProxy: (target: string, reverseFirst?: boolean) => void;
  onClearDeviceProxy: () => void;
  onToggleGuide: () => void;
  onUseExternalPreset: (port: number) => void;
  onPushCaCert: (defaultPath?: string | null) => void;
  onCopySnippet: () => void;
}

export function ProxyControlsPanel({
  activeSerial,
  status,
  extTools,
  activePort,
  deviceProxy,
  deviceProxyBusy,
  certBusy,
  isCapturing,
  recommendedTarget,
  showGuide,
  copiedSnippet,
  onApplyDeviceProxy,
  onClearDeviceProxy,
  onToggleGuide,
  onUseExternalPreset,
  onPushCaCert,
  onCopySnippet,
}: ProxyControlsPanelProps) {
  return (
    <>
      {/* Device Proxy & Info Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <Wifi className="h-3.5 w-3.5 text-emerald-500" />
            <span>Host LAN:</span>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              {status?.lanIp ?? "—"}:{activePort}
            </code>
          </div>
          <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <span>Device Proxy:</span>
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              {activeSerial ? (deviceProxy ?? "None") : "No device"}
            </code>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy || !isCapturing}
            onClick={() => onApplyDeviceProxy(recommendedTarget, false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
          >
            Set Proxy ({recommendedTarget})
          </button>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy || !isCapturing}
            onClick={() => onApplyDeviceProxy(`127.0.0.1:${activePort}`, true)}
            title="Uses adb reverse so USB devices can route without LAN Wi-Fi"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            USB Reverse
          </button>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy || !deviceProxy}
            onClick={onClearDeviceProxy}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
            Clear Proxy
          </button>
          <button
            type="button"
            onClick={onToggleGuide}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Info className="h-3.5 w-3.5" />
            HTTPS Note
            {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* External Proxy Presets (Proxyman / Charles) & CA Cert Push */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            External Proxy:
          </span>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy}
            onClick={() => onUseExternalPreset(9090)}
            title="Stop local capture and route device to Proxyman on port 9090"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                extTools?.proxymanInstalled ? "bg-emerald-500" : "bg-zinc-400"
              }`}
            />
            Proxyman (:9090)
          </button>
          <button
            type="button"
            disabled={!activeSerial || deviceProxyBusy}
            onClick={() => onUseExternalPreset(8888)}
            title="Stop local capture and route device to Charles Proxy on port 8888"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                extTools?.charlesInstalled ? "bg-emerald-500" : "bg-zinc-400"
              }`}
            />
            Charles (:8888)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeSerial || certBusy}
            onClick={() => onPushCaCert(null)}
            title="Push a Proxyman, Charles, or mitmproxy CA certificate (.pem/.crt/.cer) to /sdcard/Download and open Android's cert installer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            {certBusy ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <FileKey2 className="h-3 w-3" />
            )}
            Push CA Cert (ADB)
          </button>

          {extTools?.mitmproxyCertPath && (
            <button
              type="button"
              disabled={!activeSerial || certBusy}
              onClick={() => onPushCaCert(extTools.mitmproxyCertPath)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              Use mitmproxy CA
            </button>
          )}
        </div>
      </div>

      {/* Collapsible HTTPS / Cert Guide */}
      {showGuide && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-zinc-700 dark:text-zinc-300">
          <p className="font-medium text-amber-800 dark:text-amber-300">
            What this built-in proxy captures without installing a certificate
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-zinc-600 dark:text-zinc-400">
            <li>
              <strong className="text-zinc-800 dark:text-zinc-200">Plain HTTP:</strong> full URL, headers, status code, timing, and request/response body previews.
            </li>
            <li>
              <strong className="text-zinc-800 dark:text-zinc-200">HTTPS (CONNECT tunnel):</strong> destination host/port, status, duration, and bytes transferred — payloads stay encrypted.
            </li>
            <li>
              <strong className="text-zinc-800 dark:text-zinc-200">Own debug apps (HTTPS body decryption):</strong> pair your app with a debug CA proxy (such as <code className="font-mono">mitmproxy</code>) and add this debug-only config:
            </li>
          </ul>
          <div className="relative mt-2 rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onCopySnippet}
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[10px] text-zinc-200 hover:bg-zinc-700"
            >
              {copiedSnippet ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedSnippet ? "Copied" : "Copy"}
            </button>
            <pre className="overflow-x-auto pr-16">{NETWORK_SECURITY_CONFIG_SNIPPET}</pre>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            Third-party apps like YouTube and Gmail enforce system-only CA trust, certificate pinning, and often QUIC/HTTP3 (UDP 443), so they cannot be decrypted through an HTTP proxy.
          </p>
        </div>
      )}
    </>
  );
}
