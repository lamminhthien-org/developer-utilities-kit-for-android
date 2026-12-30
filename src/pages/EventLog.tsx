import { useCallback, useEffect, useMemo, useState } from "react";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import {
  CheckCircle2,
  Copy,
  Download,
  HardDrive,
  History,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { EventLogEntry, EventLogStats } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type CategoryFilter = "all" | "adb" | "emulator" | "app" | "system";
type StatusFilter = "all" | "ok" | "error";

const CATEGORY_BADGE: Record<string, string> = {
  adb: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  emulator: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  scrcpy: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  app: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  system: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function EventLogPage() {
  const devices = useDevicesStore((s) => s.devices);
  const addToast = useUiStore((s) => s.addToast);

  const [entries, setEntries] = useState<EventLogEntry[]>([]);
  const [stats, setStats] = useState<EventLogStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [live, setLive] = useState(true);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [serialFilter, setSerialFilter] = useState<string>("all");
  const [daysFilter, setDaysFilter] = useState<number>(7);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, logStats] = await Promise.all([
        api.getEventLogs({
          limit: 500,
          category: category === "all" ? undefined : category,
          search: search.trim() || undefined,
          successOnly: statusFilter === "ok",
          failedOnly: statusFilter === "error",
          serial: serialFilter === "all" ? undefined : serialFilter,
          days: daysFilter,
        }),
        api.getEventLogStats(),
      ]);
      setEntries(list);
      setStats(logStats);
      setSelectedId((prev) =>
        prev && list.some((e) => e.id === prev) ? prev : list[0]?.id ?? null,
      );
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to load event logs",
        message: formatError(err),
      });
    } finally {
      setLoading(false);
    }
  }, [category, search, statusFilter, serialFilter, daysFilter, addToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Live event listener
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const sub = async () => {
      try {
        const fn = await api.onEventLogEntry((entry) => {
          if (cancelled) return;
          if (category !== "all" && entry.category !== category) return;
          if (statusFilter === "ok" && !entry.success) return;
          if (statusFilter === "error" && entry.success) return;
          if (serialFilter !== "all" && entry.serial !== serialFilter) return;
          const q = search.trim().toLowerCase();
          if (q) {
            const hay = `${entry.command} ${entry.action} ${entry.stdout} ${entry.stderr} ${entry.serial ?? ""}`.toLowerCase();
            if (!hay.includes(q)) return;
          }
          setEntries((prev) => [entry, ...prev].slice(0, 500));
        });
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      } catch {
        // ignore if event bridge unavailable
      }
    };

    void sub();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [live, category, statusFilter, serialFilter, search]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId],
  );

  const uniqueSerials = useMemo(() => {
    const s = new Set<string>();
    for (const d of devices) s.add(d.serial);
    for (const e of entries) {
      if (e.serial) s.add(e.serial);
    }
    return Array.from(s).sort();
  }, [devices, entries]);

  const okCount = useMemo(() => entries.filter((e) => e.success).length, [entries]);
  const errCount = useMemo(() => entries.filter((e) => !e.success).length, [entries]);

  const usagePercent = useMemo(() => {
    if (!stats || stats.maxBytes <= 0) return 0;
    return Math.min(100, (stats.totalBytes / stats.maxBytes) * 100);
  }, [stats]);

  const handleExportGzip = async () => {
    setExporting(true);
    try {
      const todayStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const chosenPath = await saveDialog({
        title: "Download Event Log (.jsonl.gz)",
        defaultPath: `adb-event-log-${todayStamp}.jsonl.gz`,
        filters: [{ name: "Gzip Archive", extensions: ["gz"] }],
      });
      if (!chosenPath) return;

      const res = await api.exportEventLogsGzip({
        savePath: chosenPath,
        days: daysFilter,
        category: category === "all" ? null : category,
        search: search.trim() || null,
        serial: serialFilter === "all" ? null : serialFilter,
      });
      addToast({
        kind: "success",
        title: "Event log exported (.gz)",
        message: `${res.entryCount} entries · ${formatBytes(res.rawBytes)} → ${formatBytes(res.compressedBytes)}`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Export failed",
        message: formatError(err),
      });
    } finally {
      setExporting(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      const newStats = await api.clearEventLogs();
      setEntries([]);
      setStats(newStats);
      setSelectedId(null);
      addToast({ kind: "success", title: "Event logs cleared" });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to clear logs",
        message: formatError(err),
      });
    } finally {
      setClearing(false);
    }
  };

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "success", title: `Copied ${label}` });
    } catch {
      addToast({ kind: "error", title: `Failed to copy ${label}` });
    }
  };

  return (
    <div className="flex h-full flex-col gap-4 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <History className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Event Log &amp; ADB History
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Captures every ADB command line input, stdout/stderr, exit code &amp; duration (7-day retention, 100 MB safety cap).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLive((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              live
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            {live ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {live ? "Live" : "Paused"}
          </button>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => void handleExportGzip()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download .gz
          </button>

          <button
            type="button"
            onClick={() => void handleClear()}
            disabled={clearing || entries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Storage & Retention Status Bar */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
            <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
            <span className="font-medium">
              Storage: {formatBytes(stats?.totalBytes ?? 0)} / {formatBytes(stats?.maxBytes ?? 104857600)}
            </span>
            <span className="text-zinc-400">·</span>
            <span>Retention: {stats?.retentionDays ?? 7} days</span>
            <span className="text-zinc-400">·</span>
            <span>{stats?.fileCount ?? 0} daily file{(stats?.fileCount ?? 0) === 1 ? "" : "s"}</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="text-emerald-600 dark:text-emerald-400">{okCount} OK</span>
            <span className="text-red-600 dark:text-red-400">{errCount} Failed</span>
            <span className="hidden max-w-xs truncate font-mono text-[10px] sm:inline" title={stats?.logDir}>
              {stats?.logDir ?? ""}
            </span>
          </div>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all ${
              usagePercent > 85 ? "bg-red-500" : usagePercent > 60 ? "bg-amber-500" : "bg-emerald-500"
            }`}
            style={{ width: `${Math.max(usagePercent, stats && stats.totalBytes > 0 ? 1 : 0)}%` }}
          />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search command, stdout, stderr, serial…"
            className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-7 text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          {(["all", "adb", "emulator", "app", "system"] as CategoryFilter[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                category === c
                  ? "bg-emerald-500 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              {c === "adb" ? "ADB" : c}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <option value="all">All Status</option>
          <option value="ok">OK Only</option>
          <option value="error">Failed Only</option>
        </select>

        <select
          value={serialFilter}
          onChange={(e) => setSerialFilter(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <option value="all">All Devices</option>
          {uniqueSerials.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={daysFilter}
          onChange={(e) => setDaysFilter(Number(e.target.value))}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <option value={1}>Today</option>
          <option value={3}>Last 3 days</option>
          <option value={7}>Last 7 days</option>
        </select>
      </div>

      {/* Main Split View: Entry List + Inspector */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Entry list */}
        <div className="flex min-h-[260px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>{entries.length} event{entries.length === 1 ? "" : "s"}</span>
            <span>Newest first</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {loading && entries.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading event logs…
              </div>
            ) : entries.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                <History className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                <p className="font-medium text-zinc-700 dark:text-zinc-300">No events recorded yet</p>
                <p className="mt-1">Every ADB command executed by the app will appear here automatically.</p>
              </div>
            ) : (
              entries.map((entry) => {
                const selected = entry.id === selectedId;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedId(entry.id)}
                    className={`flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors ${
                      selected
                        ? "bg-emerald-500/10 dark:bg-emerald-500/15"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {entry.success ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-red-500" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            CATEGORY_BADGE[entry.category] ?? CATEGORY_BADGE.system
                          }`}
                        >
                          {entry.category}
                        </span>
                        {entry.serial && (
                          <span className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                            {entry.serial}
                          </span>
                        )}
                        <span className="ml-auto shrink-0 font-mono text-[10px] text-zinc-400">
                          {entry.durationMs}ms · {formatTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                        {entry.command}
                      </p>
                      {(entry.stderr || entry.stdout || entry.meta) && (
                        <p
                          className={`mt-0.5 truncate font-mono text-[10px] ${
                            !entry.success && entry.stderr
                              ? "text-red-500"
                              : "text-zinc-500 dark:text-zinc-400"
                          }`}
                        >
                          {entry.stderr || entry.stdout || entry.meta}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detail Inspector */}
        <div className="flex min-h-[260px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>Command Inspector</span>
            {selectedEntry && (
              <span className="font-mono text-[10px]">
                exit: {selectedEntry.exitCode ?? "n/a"} · {selectedEntry.durationMs}ms
              </span>
            )}
          </div>
          {!selectedEntry ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-zinc-400">
              Select a log entry to inspect input &amp; output
            </div>
          ) : (
            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
              {/* Metadata */}
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-50 p-2.5 text-[11px] dark:bg-zinc-950/60">
                <div>
                  <span className="text-zinc-400">Action</span>
                  <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                    {selectedEntry.action}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-400">Device</span>
                  <p className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                    {selectedEntry.serial ?? "—"}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-400">Timestamp</span>
                  <p className="font-mono text-zinc-700 dark:text-zinc-300">
                    {formatTime(selectedEntry.timestamp)}
                  </p>
                </div>
                <div>
                  <span className="text-zinc-400">Status</span>
                  <p
                    className={`font-medium ${
                      selectedEntry.success ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
                    }`}
                  >
                    {selectedEntry.success ? "Success" : "Failed"}
                    {selectedEntry.exitCode !== null ? ` (${selectedEntry.exitCode})` : ""}
                  </p>
                </div>
              </div>

              {/* Input Command */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Input Command
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("command", selectedEntry.command)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                </div>
                <pre className="whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-emerald-300 dark:border-zinc-800">
                  {selectedEntry.command}
                </pre>
              </div>

              {selectedEntry.meta && (
                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 px-2.5 py-1.5 font-mono text-[11px] text-sky-700 dark:text-sky-300">
                  {selectedEntry.meta}
                </div>
              )}

              {/* Stdout */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Output (stdout)
                    {selectedEntry.stdoutTruncated && (
                      <span className="ml-1.5 rounded bg-amber-500/15 px-1 text-[10px] font-normal text-amber-600">
                        truncated
                      </span>
                    )}
                  </span>
                  {selectedEntry.stdout && (
                    <button
                      type="button"
                      onClick={() => void handleCopy("stdout", selectedEntry.stdout)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  )}
                </div>
                <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                  {selectedEntry.stdout || "(empty)"}
                </pre>
              </div>

              {/* Stderr */}
              {selectedEntry.stderr && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-red-500">
                      Error (stderr)
                      {selectedEntry.stderrTruncated && (
                        <span className="ml-1.5 rounded bg-amber-500/15 px-1 text-[10px] font-normal text-amber-600">
                          truncated
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy("stderr", selectedEntry.stderr)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-red-500/30 bg-red-500/5 p-2.5 font-mono text-[11px] text-red-700 dark:text-red-300">
                    {selectedEntry.stderr}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
