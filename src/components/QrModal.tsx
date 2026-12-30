import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { WifiPairingEvent, WifiQrPayload } from "../lib/types";
import { formatError, useUiStore } from "../store/ui";

interface QrModalProps {
  open: boolean;
  onClose: () => void;
  onConnected?: () => void;
  onTroubleshoot?: (target?: string) => void;
}

const STAGE_STYLES: Record<string, { label: string; className: string }> = {
  waiting: {
    label: "Waiting for scan…",
    className:
      "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  pairing: {
    label: "Pairing device…",
    className:
      "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  },
  connecting: {
    label: "Connecting ADB…",
    className:
      "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
  connected: {
    label: "Connected!",
    className:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  error: {
    label: "Pairing Error",
    className:
      "bg-red-500/15 text-red-700 dark:text-red-400",
  },
};

export function QrModal({
  open,
  onClose,
  onConnected,
  onTroubleshoot,
}: QrModalProps) {
  const addToast = useUiStore((s) => s.addToast);
  const [payload, setPayload] = useState<WifiQrPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [event, setEvent] = useState<WifiPairingEvent>({
    stage: "waiting",
    message: "Open Developer options → Wireless debugging → Pair device with QR code",
    address: null,
  });

  const generateAndWatch = useCallback(async () => {
    setLoading(true);
    setEvent({
      stage: "waiting",
      message: "Open Developer options → Wireless debugging → Pair device with QR code",
      address: null,
    });
    try {
      await api.stopWifiQrWatcher().catch(() => {});
      const qr = await api.generateWifiQr();
      setPayload(qr);
      await api.startWifiQrWatcher(qr.serviceName, qr.password);
    } catch (err) {
      const msg = formatError(err);
      setEvent({ stage: "error", message: msg, address: null });
      addToast({
        kind: "error",
        title: "Failed to start QR pairing",
        message: msg,
      });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let unlisten: (() => void) | undefined;

    api
      .onWifiPairingEvent((evt) => {
        if (cancelled) return;
        setEvent(evt);
        if (evt.stage === "connected") {
          addToast({
            kind: "success",
            title: "Wireless device connected",
            message: evt.address ?? evt.message,
          });
          onConnected?.();
        } else if (evt.stage === "error") {
          addToast({
            kind: "error",
            title: "QR pairing failed",
            message: evt.message,
          });
        }
      })
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      });

    void generateAndWatch();

    return () => {
      cancelled = true;
      unlisten?.();
      void api.stopWifiQrWatcher().catch(() => {});
    };
  }, [open, generateAndWatch, addToast, onConnected]);

  if (!open) return null;

  const stageInfo = STAGE_STYLES[event.stage] ?? STAGE_STYLES.waiting;

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "info", title: `Copied ${label}` }, 2000);
    } catch {
      addToast({ kind: "error", title: "Clipboard copy failed" });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Pair via Wireless QR
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Android 11+ Wireless Debugging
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

        {/* Body */}
        <div className="p-5">
          <div className="flex flex-col items-center">
            <div className="flex h-56 w-56 items-center justify-center rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
              {loading ? (
                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
              ) : payload?.qrSvg ? (
                <div
                  className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: payload.qrSvg }}
                />
              ) : (
                <span className="text-xs text-zinc-400">No QR code</span>
              )}
            </div>

            {/* Stage indicator */}
            <div
              className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${stageInfo.className}`}
            >
              {event.stage === "connected" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : event.stage === "error" ? (
                <XCircle className="h-3.5 w-3.5" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              <span>{stageInfo.label}</span>
            </div>

            <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {event.message}
              {event.address ? ` (${event.address})` : ""}
            </p>

            {event.stage === "error" && onTroubleshoot && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTroubleshoot(event.address ?? undefined);
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
              >
                <Wrench className="h-3 w-3" />
                Troubleshoot Connection
              </button>
            )}
          </div>

          {/* Credentials */}
          {payload && (
            <div className="mt-4 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">Service</span>
                <div className="flex items-center gap-1.5">
                  <code className="max-w-[200px] truncate font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                    {payload.serviceName}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy("service name", payload.serviceName)}
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    title="Copy service name"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">Password</span>
                <div className="flex items-center gap-1.5">
                  <code className="font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                    {payload.password}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy("password", payload.password)}
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    title="Copy password"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => void generateAndWatch()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Regenerate
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-600"
          >
            {event.stage === "connected" ? "Done" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
