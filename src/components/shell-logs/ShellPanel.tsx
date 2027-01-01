import { Copy, ExternalLink, Send, Trash2 } from "lucide-react";
import { QUICK_COMMANDS } from "./constants";
import type { ShellSessionState } from "./useShellSession";

interface ShellPanelProps {
  activeSerial: string | null;
  shell: ShellSessionState;
}

export function ShellPanel({ activeSerial, shell }: ShellPanelProps) {
  const {
    currentShellEntries,
    cmdInput,
    setCmdInput,
    cmdHistory,
    historyIdx,
    setHistoryIdx,
    shellBusy,
    shellEndRef,
    executeShell,
    handleOpenExternalShell,
    handleCopyShellOutput,
    clearShellOutput,
  } = shell;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Quick commands & actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={!activeSerial || shellBusy}
              onClick={() => void executeShell(q)}
              className="rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-[10px] text-zinc-600 transition-colors hover:border-emerald-500/50 hover:text-emerald-600 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-emerald-400"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleOpenExternalShell()}
            disabled={!activeSerial}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open OS Terminal
          </button>
          <button
            type="button"
            onClick={() => void handleCopyShellOutput()}
            disabled={currentShellEntries.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            title="Copy output"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={clearShellOutput}
            disabled={currentShellEntries.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:text-red-500 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            title="Clear shell output"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal surface */}
      <div className="flex min-h-[380px] flex-1 flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 font-mono text-xs text-zinc-100 shadow-inner">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2 text-[11px] text-zinc-400">
          <span>
            adb -s{" "}
            <span className="font-semibold text-emerald-400">
              {activeSerial ?? "<no-device>"}
            </span>{" "}
            shell
          </span>
          <span>{currentShellEntries.length} commands</span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {currentShellEntries.length === 0 ? (
            <div className="text-zinc-500">
              Connected to {activeSerial ?? "no device"}. Type a shell command below or click a quick command chip.
            </div>
          ) : (
            currentShellEntries.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex items-center gap-2 text-emerald-400">
                  <span className="select-none text-zinc-500">[{entry.timestamp}]</span>
                  <span className="select-none font-bold">$</span>
                  <span className="text-zinc-100">{entry.command}</span>
                </div>
                {entry.output && (
                  <pre className="whitespace-pre-wrap break-all pl-4 text-zinc-300">
                    {entry.output}
                  </pre>
                )}
                {entry.stderr && (
                  <pre className="whitespace-pre-wrap break-all pl-4 text-red-400">
                    {entry.stderr}
                  </pre>
                )}
              </div>
            ))
          )}
          <div ref={shellEndRef} />
        </div>

        {/* Prompt input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeShell();
          }}
          className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-900/60 px-3 py-2.5"
        >
          <span className="select-none text-emerald-400">
            {activeSerial ?? "device"}:/ $
          </span>
          <input
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                const next = Math.min(historyIdx + 1, cmdHistory.length - 1);
                if (next >= 0) {
                  setHistoryIdx(next);
                  setCmdInput(cmdHistory[next]);
                }
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                const next = historyIdx - 1;
                if (next >= 0) {
                  setHistoryIdx(next);
                  setCmdInput(cmdHistory[next]);
                } else {
                  setHistoryIdx(-1);
                  setCmdInput("");
                }
              }
            }}
            disabled={!activeSerial || shellBusy}
            placeholder="Enter ADB shell command…"
            className="flex-1 bg-transparent text-xs text-zinc-100 outline-none placeholder:text-zinc-600"
            autoFocus
          />
          <button
            type="submit"
            disabled={!activeSerial || shellBusy || !cmdInput.trim()}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-600 disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
            Run
          </button>
        </form>
      </div>
    </div>
  );
}
