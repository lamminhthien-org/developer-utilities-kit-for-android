import { useState } from "react";
import { Loader2, Wifi, Wrench, X } from "lucide-react";
import { api } from "../lib/tauri";
import { formatError, useUiStore } from "../store/ui";

interface WifiConnectModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  onTroubleshoot?: (target?: string) => void;
}

type TabMode = "connect" | "pair";

export function WifiConnectModal({
  open,
  onClose,
  onSuccess,
  onTroubleshoot,
}: WifiConnectModalProps) {
  const addToast = useUiStore((s) => s.addToast);
  const [tab, setTab] = useState<TabMode>("connect");
  const [connectAddress, setConnectAddress] = useState("");
  const [pairAddress, setPairAddress] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  if (!open) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = connectAddress.trim();
    if (!addr) return;
    setBusy(true);
    setLastError(null);
    try {
      const res = await api.wifiConnect(addr);
      if (res.success) {
        addToast({
          kind: "success",
          title: "Connected via Wi-Fi",
          message: res.message || addr,
        });
        setConnectAddress("");
        setLastError(null);
        onSuccess?.();
        onClose();
      } else {
        const msg = res.message || res.stderr || "Unable to connect";
        setLastError(msg);
        addToast({
          kind: "error",
          title: "Wi-Fi connection failed",
          message: msg,
        });
      }
    } catch (err) {
      const msg = formatError(err);
      setLastError(msg);
      addToast({
        kind: "error",
        title: "Wi-Fi connection failed",
        message: msg,
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = pairAddress.trim();
    const code = pairCode.trim();
    if (!addr || !code) return;
    setBusy(true);
    setLastError(null);
    try {
      const res = await api.wifiPair(addr, code);
      if (res.success) {
        addToast({
          kind: "success",
          title: "Device paired",
          message: res.message || "Now connect using the device IP:Port.",
        });
        setPairCode("");
        setLastError(null);
        setTab("connect");
        onSuccess?.();
      } else {
        const msg = res.message || res.stderr || "Check IP:Port and code";
        setLastError(msg);
        addToast({
          kind: "error",
          title: "Pairing failed",
          message: msg,
        });
      }
    } catch (err) {
      const msg = formatError(err);
      setLastError(msg);
      addToast({
        kind: "error",
        title: "Pairing failed",
        message: msg,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Wifi className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Wireless ADB
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Connect or pair over TCP/IP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setTab("connect")}
              className={`rounded-md py-1.5 text-xs font-medium transition-all ${
                tab === "connect"
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              Connect (IP:Port)
            </button>
            <button
              type="button"
              onClick={() => setTab("pair")}
              className={`rounded-md py-1.5 text-xs font-medium transition-all ${
                tab === "pair"
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              Pair (Android 11+)
            </button>
          </div>
        </div>

        {/* Forms */}
        {tab === "connect" ? (
          <form onSubmit={handleConnect} className="space-y-4 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Device IP Address &amp; Port
              </label>
              <input
                type="text"
                value={connectAddress}
                onChange={(e) => setConnectAddress(e.target.value)}
                placeholder="192.168.1.50:5555"
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Use port <code className="font-mono">5555</code> for legacy TCP/IP
                or the dynamic port shown under Wireless debugging.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !connectAddress.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Connect
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePair} className="space-y-4 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Pairing IP Address &amp; Port
              </label>
              <input
                type="text"
                value={pairAddress}
                onChange={(e) => setPairAddress(e.target.value)}
                placeholder="192.168.1.50:37123"
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                6-Digit Pairing Code
              </label>
              <input
                type="text"
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value)}
                placeholder="482913"
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs tracking-widest text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !pairAddress.trim() || !pairCode.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Pair Device
              </button>
            </div>
          </form>
        )}

        {lastError && (
          <div className="mx-5 mb-4 rounded-xl border border-red-200 bg-red-50/70 p-3 dark:border-red-900/50 dark:bg-red-950/30">
            <p className="break-words text-[11px] leading-relaxed text-red-700 dark:text-red-300">
              {lastError}
            </p>
            {onTroubleshoot && (
              <button
                type="button"
                onClick={() => {
                  const target =
                    (tab === "pair" ? pairAddress : connectAddress).trim() ||
                    undefined;
                  onClose();
                  onTroubleshoot(target);
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
              >
                <Wrench className="h-3 w-3" />
                Troubleshoot Connection
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
