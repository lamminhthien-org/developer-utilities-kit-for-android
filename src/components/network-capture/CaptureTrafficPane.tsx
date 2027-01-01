import { Lock, Radio, Unlock } from "lucide-react";
import type { ProxyCaptureEntry } from "../../lib/types";
import {
  formatBytes,
  formatTime,
  prettyBody,
  statusBadgeClass,
  type DetailTab,
} from "./utils";

interface CaptureTrafficPaneProps {
  filteredEntries: ProxyCaptureEntry[];
  selectedId: string | null;
  selectedEntry: ProxyCaptureEntry | null;
  detailTab: DetailTab;
  isCapturing: boolean;
  onSelectEntry: (entry: ProxyCaptureEntry) => void;
  onDetailTabChange: (tab: DetailTab) => void;
}

export function CaptureTrafficPane({
  filteredEntries,
  selectedId,
  selectedEntry,
  detailTab,
  isCapturing,
  onSelectEntry,
  onDetailTabChange,
}: CaptureTrafficPaneProps) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Request list */}
      <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-7">
        <div className="grid grid-cols-[64px_76px_1fr_72px_68px_68px] gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
          <span>Status</span>
          <span>Method</span>
          <span>Host / Path</span>
          <span className="text-right">Size</span>
          <span className="text-right">Time</span>
          <span className="text-right">At</span>
        </div>
        <div className="flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/70">
          {filteredEntries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <Radio className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
              <p className="font-medium text-zinc-700 dark:text-zinc-300">
                {isCapturing ? "Waiting for traffic…" : "Proxy is stopped"}
              </p>
              <p className="mt-1 max-w-xs text-[11px]">
                {isCapturing
                  ? "Open a browser or app on your Android device to inspect live requests."
                  : "Choose Built-in or mitmproxy and click Start Proxy to capture traffic and auto-route your device."}
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const isSelected = entry.id === selectedId;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectEntry(entry)}
                  className={`grid w-full grid-cols-[64px_76px_1fr_72px_68px_68px] items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? "bg-emerald-500/10"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  }`}
                >
                  <span
                    className={`inline-flex w-fit items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                      entry.status,
                      entry.error,
                    )}`}
                  >
                    {entry.status ?? (entry.error ? "ERR" : "…")}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                    {entry.encrypted ? (
                      <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                    ) : (
                      <Unlock className="h-3 w-3 shrink-0 text-emerald-500" />
                    )}
                    {entry.method}
                  </span>
                  <div className="min-w-0 truncate">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {entry.host}
                    </span>
                    {entry.path && (
                      <span className="ml-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {entry.path}
                      </span>
                    )}
                  </div>
                  <span className="text-right font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {formatBytes(entry.bytesSent + entry.bytesReceived)}
                  </span>
                  <span className="text-right font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {entry.durationMs !== null ? `${entry.durationMs}ms` : "…"}
                  </span>
                  <span className="text-right font-mono text-[10px] text-zinc-400">
                    {formatTime(entry.timestamp)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Details inspector */}
      <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-5">
        {!selectedEntry ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Select a captured request to inspect headers, metadata, and payload previews.
          </div>
        ) : (
          <>
            <div className="border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                      selectedEntry.status,
                      selectedEntry.error,
                    )}`}
                  >
                    {selectedEntry.status ?? (selectedEntry.error ? "ERR" : "PENDING")}
                  </span>
                  <span className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {selectedEntry.method} {selectedEntry.url}
                  </span>
                </div>
              </div>
              <div className="mt-2 flex gap-1">
                {(["overview", "request", "response"] as DetailTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => onDetailTabChange(tab)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                      detailTab === tab
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 text-xs">
              {detailTab === "overview" && (
                <div className="space-y-3">
                  {selectedEntry.encrypted && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Lock className="h-3.5 w-3.5" />
                        Encrypted HTTPS Tunnel
                      </div>
                      <p className="mt-1 opacity-90">
                        Only connection metadata (host, port, duration, bytes transferred) is visible without a debug CA certificate configured in the app.
                      </p>
                    </div>
                  )}
                  {selectedEntry.error && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                      {selectedEntry.error}
                    </div>
                  )}
                  <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-[11px]">
                    <dt className="text-zinc-500 dark:text-zinc-400">Protocol</dt>
                    <dd className="font-mono uppercase text-zinc-900 dark:text-zinc-100">
                      {selectedEntry.protocol}
                    </dd>
                    <dt className="text-zinc-500 dark:text-zinc-400">Host</dt>
                    <dd className="break-all font-mono text-zinc-900 dark:text-zinc-100">
                      {selectedEntry.host}:{selectedEntry.port}
                    </dd>
                    <dt className="text-zinc-500 dark:text-zinc-400">Duration</dt>
                    <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                      {selectedEntry.durationMs !== null ? `${selectedEntry.durationMs} ms` : "In progress"}
                    </dd>
                    <dt className="text-zinc-500 dark:text-zinc-400">Sent / Recv</dt>
                    <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                      {formatBytes(selectedEntry.bytesSent)} ↑ / {formatBytes(selectedEntry.bytesReceived)} ↓
                    </dd>
                    {selectedEntry.contentType && (
                      <>
                        <dt className="text-zinc-500 dark:text-zinc-400">Content-Type</dt>
                        <dd className="break-all font-mono text-zinc-900 dark:text-zinc-100">
                          {selectedEntry.contentType}
                        </dd>
                      </>
                    )}
                    <dt className="text-zinc-500 dark:text-zinc-400">Timestamp</dt>
                    <dd className="font-mono text-zinc-900 dark:text-zinc-100">
                      {selectedEntry.timestamp}
                    </dd>
                  </dl>
                </div>
              )}

              {detailTab === "request" && (
                <div className="space-y-3">
                  <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Headers
                    </h4>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                      {Object.keys(selectedEntry.requestHeaders).length === 0 ? (
                        <span className="text-zinc-400">No headers captured</span>
                      ) : (
                        Object.entries(selectedEntry.requestHeaders).map(([k, v]) => (
                          <div key={k} className="break-all py-0.5">
                            <span className="text-emerald-600 dark:text-emerald-400">{k}:</span>{" "}
                            <span className="text-zinc-700 dark:text-zinc-300">{v}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Body Preview
                    </h4>
                    {selectedEntry.requestBodyPreview ? (
                      <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
                        {prettyBody(selectedEntry.requestBodyPreview)}
                      </pre>
                    ) : (
                      <p className="text-[11px] text-zinc-400">
                        {selectedEntry.encrypted
                          ? "Encrypted payload (HTTPS tunnel)"
                          : "No request body"}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {detailTab === "response" && (
                <div className="space-y-3">
                  <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Headers
                    </h4>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                      {Object.keys(selectedEntry.responseHeaders).length === 0 ? (
                        <span className="text-zinc-400">
                          {selectedEntry.encrypted
                            ? "Encrypted response headers (HTTPS tunnel)"
                            : "No headers captured"}
                        </span>
                      ) : (
                        Object.entries(selectedEntry.responseHeaders).map(([k, v]) => (
                          <div key={k} className="break-all py-0.5">
                            <span className="text-emerald-600 dark:text-emerald-400">{k}:</span>{" "}
                            <span className="text-zinc-700 dark:text-zinc-300">{v}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Body Preview
                      {selectedEntry.bodyTruncated && (
                        <span className="ml-1.5 text-[10px] font-normal text-amber-500">
                          (truncated to 64 KB)
                        </span>
                      )}
                    </h4>
                    {selectedEntry.responseBodyPreview ? (
                      <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
                        {prettyBody(selectedEntry.responseBodyPreview)}
                      </pre>
                    ) : (
                      <p className="text-[11px] text-zinc-400">
                        {selectedEntry.encrypted
                          ? "Encrypted payload (HTTPS tunnel)"
                          : "No response body"}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
