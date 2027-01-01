import { Copy } from "lucide-react";
import type { EventLogEntry } from "../../lib/types";
import { formatTime } from "./eventLogUtils";

interface EventLogInspectorProps {
  selectedEntry: EventLogEntry | null;
  onCopy: (label: string, text: string) => void;
}

export function EventLogInspector({ selectedEntry, onCopy }: EventLogInspectorProps) {
  return (
    <div className="flex min-h-[260px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span>Command Inspector</span>
        {selectedEntry && (
          <span className="font-mono text-[10px]">
            exit: {selectedEntry.exitCode ?? "n/a"} · {selectedEntry.durationMs}ms
          </span>
        )}
      </div>
      {!selectedEntry ? (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-zinc-400">
          Select a log entry to inspect input &amp; output
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
          {/* Metadata */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-50 p-2.5 text-[11px] dark:bg-zinc-950/60">
            <div>
              <span className="text-zinc-400">Action</span>
              <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                {selectedEntry.action}
              </p>
            </div>
            <div>
              <span className="text-zinc-400">Device</span>
              <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                {selectedEntry.serial ?? "—"}
              </p>
            </div>
            <div>
              <span className="text-zinc-400">Timestamp</span>
              <p className="font-mono text-zinc-700 dark:text-zinc-300">
                {formatTime(selectedEntry.timestamp)}
              </p>
            </div>
            <div>
              <span className="text-zinc-400">Status</span>
              <p
                className={`font-medium ${
                  selectedEntry.success ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
                }`}
              >
                {selectedEntry.success ? "Success" : "Failed"}
                {selectedEntry.exitCode !== null ? ` (${selectedEntry.exitCode})` : ""}
              </p>
            </div>
          </div>

          {/* Input Command */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Input Command
              </span>
              <button
                type="button"
                onClick={() => onCopy("command", selectedEntry.command)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-emerald-300 dark:border-zinc-800">
              {selectedEntry.command}
            </pre>
          </div>

          {selectedEntry.meta && (
            <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 px-2.5 py-1.5 font-mono text-[11px] text-sky-700 dark:text-sky-300">
              {selectedEntry.meta}
            </div>
          )}

          {/* Stdout */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Output (stdout)
                {selectedEntry.stdoutTruncated && (
                  <span className="ml-1.5 rounded bg-amber-500/15 px-1 text-[10px] font-normal text-amber-600">
                    truncated
                  </span>
                )}
              </span>
              {selectedEntry.stdout && (
                <button
                  type="button"
                  onClick={() => onCopy("stdout", selectedEntry.stdout)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              )}
            </div>
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
              {selectedEntry.stdout || "(empty)"}
            </pre>
          </div>

          {/* Stderr */}
          {selectedEntry.stderr && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-red-500">
                  Error (stderr)
                  {selectedEntry.stderrTruncated && (
                    <span className="ml-1.5 rounded bg-amber-500/15 px-1 text-[10px] font-normal text-amber-600">
                      truncated
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onCopy("stderr", selectedEntry.stderr)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              </div>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-red-500/30 bg-red-500/5 p-2.5 font-mono text-[11px] text-red-700 dark:text-red-300">
                {selectedEntry.stderr}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
