import { useState } from "react";
import { Camera, Circle, Loader2, Terminal } from "lucide-react";
import { api } from "../../lib/tauri";
import { formatError, useUiStore } from "../../store/ui";

interface MediaQuickShellCardProps {
  activeSerial: string | null;
}

export function MediaQuickShellCard({
  activeSerial,
}: MediaQuickShellCardProps) {
  const addToast = useUiStore((s) => s.addToast);

  const [mediaBusy, setMediaBusy] = useState<"shot" | "rec" | null>(null);
  const [shellCmd, setShellCmd] = useState("");
  const [shellOut, setShellOut] = useState("");
  const [shellBusy, setShellBusy] = useState(false);

  const handleScreenshot = async () => {
    if (!activeSerial) return;
    setMediaBusy("shot");
    try {
      const savedPath = await api.takeScreenshot(activeSerial);
      addToast({
        kind: "success",
        title: "Screenshot saved",
        message: savedPath,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Screenshot failed",
        message: formatError(err),
      });
    } finally {
      setMediaBusy(null);
    }
  };

  const handleRecordClip = async () => {
    if (!activeSerial) return;
    setMediaBusy("rec");
    addToast({ kind: "info", title: "Recording 10s screen clip…" }, 3000);
    try {
      const savedPath = await api.recordScreenClip(activeSerial, 10);
      addToast({
        kind: "success",
        title: "Clip recorded",
        message: savedPath,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Recording failed",
        message: formatError(err),
      });
    } finally {
      setMediaBusy(null);
    }
  };

  const handleRunShell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSerial || !shellCmd.trim()) return;
    setShellBusy(true);
    try {
      const res = await api.runShellCommand(activeSerial, shellCmd.trim());
      setShellOut(
        [res.stdout, res.stderr].filter(Boolean).join("\n") ||
          res.message ||
          "(no output)",
      );
    } catch (err) {
      setShellOut(`Error: ${formatError(err)}`);
    } finally {
      setShellBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Terminal className="h-4 w-4 text-emerald-500" />
          Media &amp; Quick ADB Shell
        </h3>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleScreenshot()}
            disabled={!activeSerial || mediaBusy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {mediaBusy === "shot" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            Screenshot
          </button>
          <button
            type="button"
            onClick={() => void handleRecordClip()}
            disabled={!activeSerial || mediaBusy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {mediaBusy === "rec" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
            ) : (
              <Circle className="h-3.5 w-3.5 text-red-500" />
            )}
            Record 10s
          </button>
        </div>
      </div>

      <form onSubmit={handleRunShell} className="mt-4 flex gap-2">
        <input
          type="text"
          value={shellCmd}
          onChange={(e) => setShellCmd(e.target.value)}
          placeholder="getprop ro.product.model"
          className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={!activeSerial || shellBusy || !shellCmd.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-600"
        >
          {shellBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Run
        </button>
      </form>

      {shellOut && (
        <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 dark:border-zinc-800">
          {shellOut}
        </pre>
      )}
    </section>
  );
}
