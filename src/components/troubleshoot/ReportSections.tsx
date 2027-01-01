import { ChevronDown, ChevronRight, Copy } from "lucide-react";
import type { TroubleshootReport } from "../../lib/types";

interface MdnsServicesSectionProps {
  services: TroubleshootReport["mdnsServices"];
}

export function MdnsServicesSection({ services }: MdnsServicesSectionProps) {
  if (services.length === 0) return null;

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        Discovered mDNS Services
      </h4>
      <div className="mt-2 space-y-1.5">
        {services.map((svc, idx) => (
          <div
            key={`${svc.name}-${svc.address}-${idx}`}
            className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-700 shadow-sm dark:bg-zinc-900 dark:text-zinc-200"
          >
            <div className="min-w-0 truncate">
              <span className="font-semibold">{svc.name}</span>
              <span className="ml-2 text-zinc-400">{svc.serviceType}</span>
            </div>
            <span className="shrink-0 text-emerald-600 dark:text-emerald-400">
              {svc.address}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ChecklistTipsSectionProps {
  mode: "wireless" | "cable";
}

export function ChecklistTipsSection({ mode }: ChecklistTipsSectionProps) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        {mode === "wireless" ? "Wireless Checklist" : "Cable (USB) Checklist"}
      </h4>
      {mode === "wireless" ? (
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-zinc-600 dark:text-zinc-400">
          <li>
            If you see <code className="font-mono">protocol fault</code> or{" "}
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
            Use the <span className="font-medium">pairing</span> port while the
            6-digit dialog is open; after pairing, connect to the separate main
            Wireless debugging port.
          </li>
        </ul>
      ) : (
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-zinc-600 dark:text-zinc-400">
          <li>
            Make sure the cable supports{" "}
            <span className="font-medium">data transfer</span> (some cables are
            charge-only).
          </li>
          <li>
            Set USB preference to{" "}
            <span className="font-medium">File Transfer (MTP)</span> on Android
            and toggle <span className="font-medium">USB debugging</span> off
            and on.
          </li>
          <li>
            For <span className="font-medium">unauthorized</span> devices,
            unlock the phone and tap <span className="font-medium">Allow</span>{" "}
            on the RSA key dialog.
          </li>
        </ul>
      )}
    </div>
  );
}

interface AdbLogSectionProps {
  report: TroubleshootReport;
  showLog: boolean;
  onToggleLog: () => void;
  onCopyLog: () => void;
}

export function AdbLogSection({
  report,
  showLog,
  onToggleLog,
  onCopyLog,
}: AdbLogSectionProps) {
  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
      <button
        type="button"
        onClick={onToggleLog}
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
              onCopyLog();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onCopyLog();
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
  );
}
