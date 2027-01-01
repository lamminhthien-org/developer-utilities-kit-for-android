import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  QrCode,
  RotateCw,
  Wifi,
  XCircle,
} from "lucide-react";
import type { DeviceInfo, TroubleshootCheck } from "../../lib/types";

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

interface TroubleshootCheckListProps {
  checks: TroubleshootCheck[];
  restarting: boolean;
  enablingTcpip: boolean;
  usbDevices: DeviceInfo[];
  onRestartAdb: () => void;
  onOpenQr?: () => void;
  onClose: () => void;
  onEnableTcpip: (serial: string) => void;
}

export function TroubleshootCheckList({
  checks,
  restarting,
  enablingTcpip,
  usbDevices,
  onRestartAdb,
  onOpenQr,
  onClose,
  onEnableTcpip,
}: TroubleshootCheckListProps) {
  return (
    <div className="space-y-2.5">
      {checks.map((check) => (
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
                    onClick={onRestartAdb}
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
                {check.action === "enable_tcpip" && usbDevices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onEnableTcpip(usbDevices[0].serial)}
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
  );
}
