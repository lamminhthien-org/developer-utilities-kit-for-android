import { Loader2, Play, Radio, Square } from "lucide-react";
import type { ExternalProxyTools } from "../../lib/types";
import type { CaptureEngine } from "./utils";

interface CaptureHeaderProps {
  isCapturing: boolean;
  activeEngine: CaptureEngine | null;
  activePort: number;
  engine: CaptureEngine;
  extTools: ExternalProxyTools | null;
  portInput: string;
  busy: boolean;
  onSelectEngine: (next: CaptureEngine) => void;
  onPortInputChange: (value: string) => void;
  onToggleServer: () => void;
}

export function CaptureHeader({
  isCapturing,
  activeEngine,
  activePort,
  engine,
  extTools,
  portInput,
  busy,
  onSelectEngine,
  onPortInputChange,
  onToggleServer,
}: CaptureHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          <Radio className="h-5 w-5 text-emerald-500" />
          Network Capture
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Built-in HTTP/HTTPS forward proxy for inspecting device traffic in real time.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span
            className={`h-2 w-2 rounded-full ${
              isCapturing ? "animate-pulse bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
            }`}
          />
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            {isCapturing
              ? `Listening :${activePort} (${activeEngine === "mitmproxy" ? "mitmproxy" : "Built-in"})`
              : "Stopped"}
          </span>
        </div>

        <div
          className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900"
          title="Choose proxy engine"
        >
          <button
            type="button"
            disabled={isCapturing}
            onClick={() => onSelectEngine("builtin")}
            className={`rounded-md px-2 py-1 font-medium transition-colors disabled:opacity-60 ${
              engine === "builtin"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            Built-in
          </button>
          <button
            type="button"
            disabled={isCapturing || !extTools?.mitmproxyInstalled}
            onClick={() => onSelectEngine("mitmproxy")}
            title={
              extTools?.mitmproxyInstalled
                ? "Use mitmproxy for HTTPS decryption (requires CA cert)"
                : "Install mitmproxy first (brew install mitmproxy)"
            }
            className={`rounded-md px-2 py-1 font-medium transition-colors disabled:opacity-50 ${
              engine === "mitmproxy"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            mitmproxy
          </button>
        </div>

        <input
          type="number"
          min={1024}
          max={65535}
          value={portInput}
          disabled={isCapturing}
          onChange={(e) => onPortInputChange(e.target.value)}
          className="w-20 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-xs text-zinc-800 outline-none focus:border-emerald-500 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          title="Proxy port (1024-65535)"
        />

        <button
          type="button"
          onClick={onToggleServer}
          disabled={busy}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-60 ${
            isCapturing
              ? "bg-rose-600 hover:bg-rose-500"
              : "bg-emerald-600 hover:bg-emerald-500"
          }`}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isCapturing ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" />
          )}
          {isCapturing ? "Stop Proxy" : "Start Proxy"}
        </button>
      </div>
    </div>
  );
}
