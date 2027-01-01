import { Fragment } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import type { AppExitReason } from "../../lib/types";
import { getReasonBadgeClass } from "./utils";

interface ExitInfoTabProps {
  selectedPkg: string | null;
  exitInfos: AppExitReason[];
  loadingExit: boolean;
  expandedRow: number | null;
  onToggleRow: (index: number | null) => void;
}

export function ExitInfoTab({
  selectedPkg,
  exitInfos,
  loadingExit,
  expandedRow,
  onToggleRow,
}: ExitInfoTabProps) {
  return (
    <div className="shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span>
          {exitInfos.length} exit record{exitInfos.length === 1 ? "" : "s"}
          {selectedPkg ? ` for ${selectedPkg}` : " (all packages)"}
        </span>
        <span className="text-[11px]">Click a row to expand raw details</span>
      </div>

      {loadingExit && exitInfos.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading historical exit info…
        </div>
      ) : exitInfos.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center gap-1.5 p-6 text-center text-xs text-zinc-500">
          <AlertTriangle className="h-6 w-6 text-zinc-300 dark:text-zinc-700" />
          <p className="font-medium text-zinc-700 dark:text-zinc-300">
            No process exit info found
          </p>
          <p>Requires Android 11+ (API 30) and recorded process exits.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <tr>
                <th className="w-8 px-3 py-2" />
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2">Process</th>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">PID</th>
                <th className="px-3 py-2">PSS / RSS</th>
                <th className="px-3 py-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {exitInfos.map((item, idx) => {
                const expanded = expandedRow === idx;
                return (
                  <Fragment key={`${item.timestamp}-${item.pid ?? idx}-${idx}`}>
                    <tr
                      onClick={() => onToggleRow(expanded ? null : idx)}
                      className="cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-3 py-2.5 text-zinc-400">
                        {expanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${getReasonBadgeClass(
                            item.reason,
                          )}`}
                        >
                          {item.reason}
                        </span>
                        {item.subreason && item.subreason !== "UNKNOWN" && (
                          <div className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                            {item.subreason}
                          </div>
                        )}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2.5 font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                        {item.process}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                        {item.timestamp}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                        {item.pid ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                        {item.pss ?? "—"} / {item.rss ?? "—"}
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-2.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                        {item.description ?? "—"}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-zinc-50/80 dark:bg-zinc-950/60">
                        <td colSpan={7} className="px-4 py-3">
                          <div className="mb-2 flex flex-wrap gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>
                              Status:{" "}
                              <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                                {item.status ?? "—"}
                              </strong>
                            </span>
                            <span>
                              Importance:{" "}
                              <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                                {item.importance ?? "—"}
                              </strong>
                            </span>
                            <span>
                              Subreason:{" "}
                              <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                                {item.subreason ?? "—"}
                              </strong>
                            </span>
                          </div>
                          <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-white p-2.5 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                            {item.raw}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
