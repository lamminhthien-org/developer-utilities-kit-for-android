import { useCallback, useEffect, useRef, useState } from "react";
import { formatError, useUiStore } from "../../store/ui";
import { useUiJourneyStore } from "../../store/uiJourney";
import {
  clearAllJourneyRecords,
  deleteJourneyRecord,
  estimateByteSize,
  getLastActiveJourneyId,
  listJourneySummaries,
  loadJourneyRecord,
  saveJourneyRecord,
  setLastActiveJourneyId,
  type SavedJourneyRecord,
  type SavedJourneySummary,
} from "./journeyStorage";

export function useJourneyPersistence(onAfterRestore: () => void) {
  const addToast = useUiStore((s) => s.addToast);

  const journeyId = useUiJourneyStore((s) => s.journeyId);
  const journeyName = useUiJourneyStore((s) => s.journeyName);
  const journeyCreatedAt = useUiJourneyStore((s) => s.journeyCreatedAt);
  const nodes = useUiJourneyStore((s) => s.nodes);
  const edges = useUiJourneyStore((s) => s.edges);
  const currentScreenId = useUiJourneyStore((s) => s.currentScreenId);
  const navigationStack = useUiJourneyStore((s) => s.navigationStack);
  const stepCounter = useUiJourneyStore((s) => s.stepCounter);
  const loadSavedJourney = useUiJourneyStore((s) => s.loadSavedJourney);

  const [historyItems, setHistoryItems] = useState<SavedJourneySummary[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const hydratedRef = useRef(false);

  const refreshHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const { items, totalBytes: bytes } = await listJourneySummaries();
      setHistoryItems(items);
      setTotalBytes(bytes);
    } catch {
      // ignore IndexedDB unavailable
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Auto-restore last active journey on first mount if canvas is empty
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    const init = async () => {
      await refreshHistory();
      if (useUiJourneyStore.getState().nodes.length > 0) return;
      const lastId = getLastActiveJourneyId();
      if (!lastId) return;
      try {
        const rec = await loadJourneyRecord(lastId);
        if (rec && rec.payload.nodes.length > 0) {
          loadSavedJourney(rec.id, rec.name, rec.createdAt, rec.payload);
          onAfterRestore();
        }
      } catch {
        // ignore corrupt record
      }
    };
    void init();
  }, [loadSavedJourney, onAfterRestore, refreshHistory]);

  // Debounced auto-save current journey into IndexedDB
  useEffect(() => {
    if (!journeyId || nodes.length === 0) return;
    const timer = window.setTimeout(async () => {
      const now = new Date().toISOString();
      const payload = {
        version: 1 as const,
        exportedAt: now,
        currentScreenId,
        navigationStack,
        stepCounter,
        nodes,
        edges,
      };
      const firstNode = nodes[0];
      const record: SavedJourneyRecord = {
        id: journeyId,
        name: journeyName || firstNode?.data.title || "Untitled Journey",
        packageName: firstNode?.data.packageName ?? null,
        createdAt: journeyCreatedAt || now,
        updatedAt: now,
        screenCount: nodes.length,
        stepCount: edges.length,
        sizeBytes: estimateByteSize(payload),
        thumbnailDataUrl: firstNode?.data.snapshot.screenDataUrl ?? null,
        payload,
      };
      try {
        await saveJourneyRecord(record);
        setLastActiveJourneyId(journeyId);
        await refreshHistory();
      } catch {
        // ignore quota errors
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    journeyId,
    journeyName,
    journeyCreatedAt,
    nodes,
    edges,
    currentScreenId,
    navigationStack,
    stepCounter,
    refreshHistory,
  ]);

  const handleOpenHistoryItem = useCallback(
    async (id: string) => {
      try {
        const rec = await loadJourneyRecord(id);
        if (!rec) {
          addToast({ kind: "error", title: "Journey not found" });
          return false;
        }
        loadSavedJourney(rec.id, rec.name, rec.createdAt, rec.payload);
        setLastActiveJourneyId(rec.id);
        onAfterRestore();
        addToast({
          kind: "success",
          title: `Opened "${rec.name}"`,
          message: `${rec.screenCount} screens · ${rec.stepCount} steps`,
        });
        return true;
      } catch (err) {
        addToast({
          kind: "error",
          title: "Failed to open journey",
          message: formatError(err),
        });
        return false;
      }
    },
    [loadSavedJourney, onAfterRestore, addToast],
  );

  const handleDeleteHistoryItem = useCallback(
    async (id: string) => {
      try {
        await deleteJourneyRecord(id);
        await refreshHistory();
        addToast({ kind: "success", title: "Deleted saved journey" });
      } catch (err) {
        addToast({
          kind: "error",
          title: "Delete failed",
          message: formatError(err),
        });
      }
    },
    [refreshHistory, addToast],
  );

  const handleCleanupKeepLatest = useCallback(
    async (keepCount: number) => {
      const toDelete = historyItems.slice(keepCount);
      if (toDelete.length === 0) return;
      try {
        for (const item of toDelete) {
          await deleteJourneyRecord(item.id);
        }
        await refreshHistory();
        addToast({
          kind: "success",
          title: `Cleaned up ${toDelete.length} old journey${toDelete.length === 1 ? "" : "s"}`,
        });
      } catch (err) {
        addToast({
          kind: "error",
          title: "Cleanup failed",
          message: formatError(err),
        });
      }
    },
    [historyItems, refreshHistory, addToast],
  );

  const handleCleanupAll = useCallback(async () => {
    try {
      await clearAllJourneyRecords();
      await refreshHistory();
      addToast({
        kind: "success",
        title: "All saved journeys cleared",
        message: "Local storage has been freed.",
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Cleanup failed",
        message: formatError(err),
      });
    }
  }, [refreshHistory, addToast]);

  return {
    historyItems,
    totalBytes,
    loadingHistory,
    refreshHistory,
    handleOpenHistoryItem,
    handleDeleteHistoryItem,
    handleCleanupKeepLatest,
    handleCleanupAll,
  };
}
