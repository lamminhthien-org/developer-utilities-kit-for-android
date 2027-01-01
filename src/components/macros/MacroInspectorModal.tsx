import { Check, Code2, Copy, Terminal, X } from "lucide-react";
import type { MacroScript } from "../../lib/types";
import { buildShellScript } from "./macroUtils";

interface MacroInspectorModalProps {
  tab: "json" | "shell";
  script: MacroScript;
  copied: boolean;
  onTabChange: (tab: "json" | "shell") => void;
  onCopy: () => void;
  onClose: () => void;
}

export function MacroInspectorModal({
  tab,
  script,
  copied,
  onTabChange,
  onCopy,
  onClose,
}: MacroInspectorModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTabChange("shell")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                tab === "shell"
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              ADB Commands
            </button>
            <button
              type="button"
              onClick={() => onTabChange("json")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                tab === "json"
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              JSON
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <pre className="flex-1 overflow-auto bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-400">
          {tab === "shell"
            ? buildShellScript(script)
            : JSON.stringify(script, null, 2)}
        </pre>
      </div>
    </div>
  );
}
