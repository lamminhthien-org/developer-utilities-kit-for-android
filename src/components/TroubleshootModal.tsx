import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Info,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCw,
  Wifi,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { TroubleshootCheck, TroubleshootReport } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

interface TroubleshootModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: "wireless" | "cable";
  initialTarget?: string;
  onOpenQr?: () => void;
  onDevicesChanged?: () => void;
}

type Mode = "wireless" | "cable";

function StatusIcon({ status }: { status: TroubleshootCheck["status"] }) {
  switch (status) {
    case "ok":
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />;
    case "warn":
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />;
    case "error":
      return <XCircle className="h-4 w-4 shrink-0 text-red-500" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-sky-500" />;
  }
}

function statusBorder(status: TroubleshootCheck["status"]): string {
  switch (status) {
    case "ok":
      return "border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20";
    case "warn":
      return "border-amber-200/80 bg-amber-50/50 dark:border-amber-900/40 dark:bg-amber-950/20";
    case "error":
      return "border-red-200/80 bg-red-50/50 dark:border-red-900/40 dark:bg-red-950/20";
    default:
      return "border-zinc-200 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-950/40";
  }
}

export function TroubleshootModal({
  open,
  onClose,
  initialMode = "wireless",
  initialTarget = "",
  onOpenQr,
  onDevicesChanged,
}: TroubleshootModalProps) {
  const addToast = useUiStore((s) => s.addToast);
  const devices = useDevicesStore((s) => s.devices);

  const [mode, setMode] = useState<Mode>(initialMode);
  const [target, setTarget] = useState(initialTarget);
  const [running, setRunning] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [enablingTcpip, setEnablingTcpip] = useState(false);
  const [report, setReport] = useState<TroubleshootReport | null>(null);
  const [showLog, setShowLog] = useState(false);

  const usbDevices = devices.filter(
    (d) => d.transport === "usb" && d.state === "device",
  );

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setTarget(initialTarget);
      setShowLog(false);
    }
  }, [open, initialMode, initialTarget]);

  const runDiagnostics = useCallback(
    async (runMode: Mode, runTarget?: string) => {
      setRunning(true);
      try {
        const res = await api.diagnoseConnection(
          runMode,
          runMode === "wireless" ? runTarget?.trim() || null : null,
        );
        setReport(res);
      } catch (err) {
        addToast({
          kind: "error",
          title: "Diagnostics failed",
          message: formatError(err),
        });
      } finally {
        setRunning(false);
      }
    },
    [addToast],
  );

  useEffect(() => {
    if (!open) return;
    void runDiagnostics(mode, mode === "wireless" ? target : undefined);
    // Intentionally re-run only when modal opens or mode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  if (!open) return null;

  const handleRestartAdb = async () => {
    setRestarting(true);
    try {
      const res = await api.restartAdbServer();
      if (res.success) {
        addToast({
          kind: "success",
          title: "ADB server restarted",
          message: "Re-running connection diagnostics…",
        });
        onDevicesChanged?.();
        await runDiagnostics(mode, mode === "wireless" ? target : undefined);
      } else {
        addToast({
          kind: "error",
          title: "Restart failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Restart failed",
        message: formatError(err),
      });
    } finally {
      setRestarting(false);
    }
  };

  const handleEnableTcpip = async (serial: string) => {
    setEnablingTcpip(true);
    try {
      const res = await api.resetUsbTcpip(serial, 5555);
      if (res.success) {
        addToast({
          kind: "success",
          title: "TCP/IP enabled on port 5555",
          message: res.message || `Device ${serial} is ready for Wi-Fi connect.`,
        });
        onDevicesChanged?.();
      } else {
        addToast({
          kind: "error",
          title: "Failed to enable TCP/IP",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to enable TCP/IP",
        message: formatError(err),
      });
    } finally {
      setEnablingTcpip(false);
    }
  };

  const handleCopyLog = async () => {
    if (!report || report.logTail.length === 0) return;
    try {
      await navigator.clipboard.writeText(report.logTail.join("\n"));
      addToast({ kind: "info", title: "Copied ADB server log" }, 2000);
    } catch {
      addToast({ kind: "error", title: "Clipboard copy failed" });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Wrench className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Connection Troubleshooter
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Diagnose and fix wireless pairing or USB cable issues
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

        {/* Mode Tabs & Quick Actions */}
        <div className="shrink-0 space-y-3 border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => setMode("wireless")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  mode === "wireless"
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <Wifi className="h-3.5 w-3.5" />
                Wireless
              </button>
              <button
                type="button"
                onClick={() => setMode("cable")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  mode === "cable"
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <Cable className="h-3.5 w-3.5" />
                Cable (USB)
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRestartAdb()}
                disabled={restarting || running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
              >
                {restarting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5" />
                )}
                Restart ADB Server
              </button>
              <button
                type="button"
                onClick={() =>
                  void runDiagnostics(mode, mode === "wireless" ? target : undefined)
                }
                disabled={running || restarting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                title="Re-run diagnostics"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`}
                />
                Re-check
              </button>
            </div>
          </div>

          {mode === "wireless" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runDiagnostics("wireless", target);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="Optional IP:Port to probe (e.g. 192.168.100.99:33073)"
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={running}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                Probe
              </button>
            </form>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {running && !report ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
              Running {mode} diagnostics…
            </div>
          ) : (
            <>
              {/* Checks list */}
              <div className="space-y-2.5">
                {report?.checks.map((check) => (
                  <div
                    key={check.id}
                    className={`rounded-xl border p-3 ${statusBorder(check.status)}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5">
                        <StatusIcon status={check.status} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {check.title}
                          </h3>
                          {check.action === "restart_adb" && (
                            <button
                              type="button"
                              onClick={() => void handleRestartAdb()}
                              disabled={restarting}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400"
                            >
                              <RotateCw className="h-3 w-3" />
                              Restart ADB
                            </button>
                          )}
                          {check.action === "open_qr" && onOpenQr && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenQr();
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400"
                            >
                              <QrCode className="h-3 w-3" />
                              Pair via QR
                            </button>
                          )}
                          {check.action === "enable_tcpip" &&
                            usbDevices.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleEnableTcpip(usbDevices[0].serial)
                                }
                                disabled={enablingTcpip}
                                className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-700 hover:bg-sky-500/25 dark:text-sky-400"
                              >
                                {enablingTcpip ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Wifi className="h-3 w-3" />
                                )}
                                Enable TCP/IP :5555
                              </button>
                            )}
                        </div>
                        <p className="mt-0.5 break-words text-[11px] text-zinc-700 dark:text-zinc-300">
                          {check.detail}
                        </p>
                        {check.hint && (
                          <p className="mt-1 break-words text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {check.hint}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Discovered mDNS services */}
              {mode === "wireless" &&
                report &&
                report.mdnsServices.length > 0 && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Discovered mDNS Services
                    </h4>
                    <div className="mt-2 space-y-1.5">
                      {report.mdnsServices.map((svc, idx) => (
                        <div
                          key={`${svc.name}-${svc.address}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-700 shadow-sm dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold">{svc.name}</span>
                            <span className="ml-2 text-zinc-400">
                              {svc.serviceType}
                            </span>
                          </div>
                          <span className="shrink-0 text-emerald-600 dark:text-emerald-400">
                            {svc.address}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Common Tips */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  {mode === "wireless" ? "Wireless Checklist" : "Cable (USB) Checklist"}
                </h4>
                {mode === "wireless" ? (
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <li>
                      If you see{" "}
                      <code className="font-mono">protocol fault</code> or{" "}
                      <code className="font-mono">Undefined error: 0</code>, click{" "}
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        Restart ADB Server
                      </span>{" "}
                      and try again.
                    </li>
                    <li>
                      On macOS, check{" "}
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        System Settings → Privacy &amp; Security → Local Network
                      </span>{" "}
                      to ensure the app/terminal can reach LAN devices.
                    </li>
                    <li>
                      Use the <span className="font-medium">pairing</span> port
                      while the 6-digit dialog is open; after pairing, connect to
                      the separate main Wireless debugging port.
                    </li>
                  </ul>
                ) : (
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <li>
                      Make sure the cable supports{" "}
                      <span className="font-medium">data transfer</span> (some
                      cables are charge-only).
                    </li>
                    <li>
                      Set USB preference to{" "}
                      <span className="font-medium">File Transfer (MTP)</span> on
                      Android and toggle{" "}
                      <span className="font-medium">USB debugging</span> off and
                      on.
                    </li>
                    <li>
                      For <span className="font-medium">unauthorized</span>{" "}
                      devices, unlock the phone and tap{" "}
                      <span className="font-medium">Allow</span> on the RSA key
                      dialog.
                    </li>
                  </ul>
                )}
              </div>

              {/* Expandable ADB Server Log */}
              {report && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setShowLog((v) => !v)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800/50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {showLog ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      ADB Server Log
                      {report.recentErrors.length > 0 && (
                        <span className="rounded-full bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                          {report.recentErrors.length} error
                          {report.recentErrors.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </span>
                    {report.logTail.length > 0 && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopyLog();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            e.stopPropagation();
                            void handleCopyLog();
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </span>
                    )}
                  </button>
                  {showLog && (
                    <div className="border-t border-zinc-200 bg-zinc-950 p-3 dark:border-zinc-800">
                      {report.logPath && (
                        <p className="mb-2 truncate font-mono text-[10px] text-zinc-400">
                          {report.logPath}
                        </p>
                      )}
                      {report.logTail.length > 0 ? (
                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] leading-relaxed text-zinc-200">
                          {report.logTail.join("\n")}
                        </pre>
                      ) : (
                        <p className="text-[11px] text-zinc-500">
                          No ADB server log entries available.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 px-4 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
