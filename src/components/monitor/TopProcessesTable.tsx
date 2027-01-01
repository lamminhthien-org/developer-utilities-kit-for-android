import { Search } from "lucide-react";
import type { ProcessMetric } from "../../lib/types";

interface TopProcessesTableProps {
  activeSerial: string | null;
  targetPackage: string | null;
  procSearch: string;
  onProcSearchChange: (value: string) => void;
  filteredProcs: ProcessMetric[];
  onSelectPackage: (pkg: string) => void;
}

export function TopProcessesTable({
  activeSerial,
  targetPackage,
  procSearch,
  onProcSearchChange,
  filteredProcs,
  onSelectPackage,
}: TopProcessesTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Top Processes
        </h3>
        <div className="relative w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={procSearch}
            onChange={(e) => onProcSearchChange(e.target.value)}
            placeholder="Filter process or PID…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-2.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:bg-zinc-950/60 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2">PID</th>
              <th className="px-4 py-2">User</th>
              <th className="px-4 py-2 text-right">CPU %</th>
              <th className="px-4 py-2 text-right">MEM %</th>
              <th className="px-4 py-2 text-right">RES (MB)</th>
              <th className="px-4 py-2">Process / Package</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 font-mono text-[11px] dark:divide-zinc-800/80">
            {filteredProcs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center font-sans text-xs text-zinc-400">
                  {activeSerial ? "No process data yet." : "Connect a device to view processes."}
                </td>
              </tr>
            ) : (
              filteredProcs.map((p) => {
                const isTarget =
                  targetPackage &&
                  (p.name === targetPackage || p.name.startsWith(`${targetPackage}:`));
                return (
                  <tr
                    key={`${p.pid}-${p.name}`}
                    onClick={() => {
                      if (p.name.includes(".") && !p.name.startsWith("[")) {
                        onSelectPackage(p.name.split(":")[0]);
                      }
                    }}
                    className={`cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                      isTarget ? "bg-emerald-500/10" : ""
                    }`}
                  >
                    <td className="px-4 py-2 text-zinc-500">{p.pid}</td>
                    <td className="px-4 py-2 text-zinc-500">{p.user}</td>
                    <td
                      className={`px-4 py-2 text-right font-semibold ${
                        p.cpuPercent >= 20
                          ? "text-red-500"
                          : p.cpuPercent >= 5
                            ? "text-amber-500"
                            : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {p.cpuPercent.toFixed(1)}
                    </td>
                    <td className="px-4 py-2 text-right text-zinc-600 dark:text-zinc-300">
                      {p.memPercent.toFixed(1)}
                    </td>
                    <td className="px-4 py-2 text-right text-sky-600 dark:text-sky-400">
                      {p.resMb.toFixed(1)}
                    </td>
                    <td className="max-w-[340px] truncate px-4 py-2 text-zinc-800 dark:text-zinc-200">
                      {p.name}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
