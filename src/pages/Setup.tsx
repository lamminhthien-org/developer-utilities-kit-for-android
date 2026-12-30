import { useEffect } from "react";
import {
  CheckCircle2,
  Copy,
  FolderOpen,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";
import type { ToolStatus } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { useUiStore } from "../store/ui";

function ToolCard({
  tool,
  onCopy,
}: {
  tool: ToolStatus;
  onCopy: (label: string, text: string) => void;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-lg ${
              tool.installed
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-red-500/15 text-red-600 dark:text-red-400"
            }`}
          >
            {tool.installed ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <XCircle className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {tool.name}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {tool.installed
                ? tool.version || "Installed"
                : "Not found on PATH or app bin directory"}
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            tool.installed
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "bg-red-500/10 text-red-700 dark:text-red-400"
          }`}
        >
          {tool.installed ? "Ready" : "Missing"}
        </span>
      </div>

      {/* Resolved binary path */}
      <div className="mt-4 rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800/80 dark:bg-zinc-950/60">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Resolved Path
          </span>
          {tool.path && (
            <button
              type="button"
              onClick={() => onCopy(`${tool.name} path`, tool.path ?? "")}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Copy className="h-3 w-3" />
              Copy
            </button>
          )}
        </div>
        <p className="break-all font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
          {tool.path ?? "—"}
        </p>
      </div>

      {/* Install hints */}
      {tool.installHints.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <Terminal className="h-3.5 w-3.5" />
            Install Hints
          </h4>
          <div className="space-y-2">
            {tool.installHints.map((hint, idx) => (
              <div
                key={`${hint.manager}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                      {hint.label}
                    </span>
                    <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      {hint.manager}
                    </span>
                  </div>
                  <code className="mt-1 block truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                    {hint.command}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => onCopy(hint.label, hint.command)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SetupPage() {
  const envStatus = useDevicesStore((s) => s.envStatus);
  const envLoading = useDevicesStore((s) => s.envLoading);
  const checkEnv = useDevicesStore((s) => s.checkEnv);
  const addToast = useUiStore((s) => s.addToast);

  useEffect(() => {
    void checkEnv();
  }, [checkEnv]);

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "info", title: `Copied ${label}` }, 2000);
    } catch {
      addToast({ kind: "error", title: "Failed to copy to clipboard" });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Environment Setup
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Verify local ADB and scrcpy binaries required by Developer Utilities Kit for Android.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkEnv()}
          disabled={envLoading}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${envLoading ? "animate-spin" : ""}`} />
          Refresh Check
        </button>
      </div>

      {/* System Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Platform
          </span>
          <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {envStatus ? `${envStatus.os} / ${envStatus.arch}` : "Detecting…"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Status
          </span>
          <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
            {envStatus ? (
              envStatus.ready ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">
                    All tools ready
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-amber-500" />
                  <span className="text-amber-600 dark:text-amber-400">
                    Action required
                  </span>
                </>
              )
            ) : (
              <span className="text-zinc-400">Checking…</span>
            )}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              <FolderOpen className="h-3 w-3" />
              App Bin Dir
            </span>
            {envStatus?.appBinDir && (
              <button
                type="button"
                onClick={() => handleCopy("app bin dir", envStatus.appBinDir)}
                className="text-[10px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Copy
              </button>
            )}
          </div>
          <p
            className="mt-1 truncate font-mono text-[11px] text-zinc-700 dark:text-zinc-300"
            title={envStatus?.appBinDir ?? ""}
          >
            {envStatus?.appBinDir ?? "—"}
          </p>
        </div>
      </div>

      {/* Tool cards */}
      {envStatus && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ToolCard tool={envStatus.adb} onCopy={handleCopy} />
          <ToolCard tool={envStatus.scrcpy} onCopy={handleCopy} />
        </div>
      )}
    </div>
  );
}
