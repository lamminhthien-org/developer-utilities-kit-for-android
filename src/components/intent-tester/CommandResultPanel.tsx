import { CheckCircle2, Clock, Copy, Terminal, XCircle } from "lucide-react";
import type { IntentExecResult } from "../../lib/types";

interface CommandResultPanelProps {
  previewCommand: string;
  lastResult: IntentExecResult | null;
  onCopyCommand: (command: string) => void;
}

export function CommandResultPanel({
  previewCommand,
  lastResult,
  onCopyCommand,
}: CommandResultPanelProps) {
  return (
    <>
      {/* Live Command Preview */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            <Terminal className="h-3.5 w-3.5 text-emerald-500" />
            Live Command Preview
          </span>
          <button
            type="button"
            onClick={() => onCopyCommand(previewCommand)}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <Copy className="h-3 w-3" />
            Copy
          </button>
        </div>
        <pre className="whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-emerald-300 dark:border-zinc-800">
          {previewCommand}
        </pre>
      </div>

      {/* Last Execution Result */}
      {lastResult && (
        <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {lastResult.success ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 text-red-500" />
              )}
              <span
                className={
                  lastResult.success
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                }
              >
                {lastResult.success ? "Execution Succeeded" : "Execution Failed"}
              </span>
            </div>
            {lastResult.launchState && (
              <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {lastResult.launchState}
              </span>
            )}
          </div>

          {(lastResult.totalTimeMs !== null ||
            lastResult.waitTimeMs !== null ||
            lastResult.activity) && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
                  <Clock className="h-3 w-3" /> TotalTime
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {lastResult.totalTimeMs !== null ? `${lastResult.totalTimeMs} ms` : "—"}
                </div>
              </div>
              <div className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
                  <Clock className="h-3 w-3" /> WaitTime
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {lastResult.waitTimeMs !== null ? `${lastResult.waitTimeMs} ms` : "—"}
                </div>
              </div>
              <div className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                <div className="text-[10px] uppercase text-zinc-400">Activity</div>
                <div
                  className="mt-0.5 truncate font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200"
                  title={lastResult.activity ?? ""}
                >
                  {lastResult.activity ?? "—"}
                </div>
              </div>
            </div>
          )}

          {lastResult.stdout && (
            <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
              {lastResult.stdout}
            </pre>
          )}
          {lastResult.stderr && (
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-red-500/30 bg-red-500/5 p-2 font-mono text-[11px] text-red-700 dark:text-red-300">
              {lastResult.stderr}
            </pre>
          )}
        </div>
      )}
    </>
  );
}
