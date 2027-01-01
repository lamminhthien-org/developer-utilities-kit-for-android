import { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/tauri";
import type { ProxyCaptureEntry } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import type {
  CaptureStats,
  DetailTab,
  ProtocolFilter,
  QuickFilter,
} from "./utils";

export function useCaptureEntries() {
  const addToast = useUiStore((s) => s.addToast);

  const [entries, setEntries] = useState<ProxyCaptureEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");
  const [search, setSearch] = useState("");
  const [protocolFilter, setProtocolFilter] = useState<ProtocolFilter>("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const subscribe = async () => {
      try {
        const fn = await api.onProxyEntryEvent((entry) => {
          if (cancelled) return;
          setEntries((prev) => {
            const idx = prev.findIndex((item) => item.id === entry.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = entry;
              return copy;
            }
            const next = [...prev, entry];
            return next.length > 1000 ? next.slice(next.length - 1000) : next;
          });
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

    void subscribe();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const handleClearEntries = async () => {
    try {
      await api.clearProxyEntries();
      setEntries([]);
      setSelectedId(null);
    } catch (err) {
      addToast({ kind: "error", title: "Failed to clear capture", message: formatError(err) });
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...entries].reverse().filter((e) => {
      if (protocolFilter !== "all" && e.protocol !== protocolFilter) return false;
      if (quickFilter === "GET" || quickFilter === "POST" || quickFilter === "CONNECT") {
        if (e.method !== quickFilter) return false;
      } else if (quickFilter === "2xx") {
        if (e.status === null || e.status < 200 || e.status >= 300) return false;
      } else if (quickFilter === "err") {
        if (!e.error && (e.status === null || e.status < 400)) return false;
      }
      if (!q) return true;
      return (
        e.host.toLowerCase().includes(q) ||
        e.url.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        (e.contentType?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [entries, search, protocolFilter, quickFilter]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredEntries, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `duk-capture-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId],
  );

  const stats: CaptureStats = useMemo(() => {
    let httpCount = 0;
    let httpsCount = 0;
    let totalBytes = 0;
    for (const e of entries) {
      if (e.protocol === "https") httpsCount += 1;
      else httpCount += 1;
      totalBytes += e.bytesSent + e.bytesReceived;
    }
    return { total: entries.length, httpCount, httpsCount, totalBytes };
  }, [entries]);

  return {
    entries,
    setEntries,
    filteredEntries,
    selectedId,
    setSelectedId,
    selectedEntry,
    detailTab,
    setDetailTab,
    search,
    setSearch,
    protocolFilter,
    setProtocolFilter,
    quickFilter,
    setQuickFilter,
    stats,
    handleClearEntries,
    handleExportJson,
  };
}
