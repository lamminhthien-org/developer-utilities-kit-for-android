import type { JourneyExportPayload } from "./types";

const DB_NAME = "adb-gui-toolkit-journeys";
const DB_VERSION = 1;
const STORE_NAME = "journeys";
const ACTIVE_ID_KEY = "adb_gui_active_journey_id";

export interface SavedJourneySummary {
  id: string;
  name: string;
  packageName: string | null;
  createdAt: string;
  updatedAt: string;
  screenCount: number;
  stepCount: number;
  sizeBytes: number;
  thumbnailDataUrl: string | null;
}

export interface SavedJourneyRecord extends SavedJourneySummary {
  payload: JourneyExportPayload;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

export function getLastActiveJourneyId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveJourneyId(id: string | null): void {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_ID_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_ID_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export function estimateByteSize(value: unknown): number {
  try {
    return new Blob([JSON.stringify(value)]).size;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function saveJourneyRecord(
  record: SavedJourneyRecord,
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to save journey"));
    };
  });
}

export async function loadJourneyRecord(
  id: string,
): Promise<SavedJourneyRecord | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as SavedJourneyRecord | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error("Failed to load journey"));
    };
  });
}

export async function listJourneySummaries(): Promise<{
  items: SavedJourneySummary[];
  totalBytes: number;
}> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as SavedJourneyRecord[]) ?? [];
      const items: SavedJourneySummary[] = rows
        .map((r) => ({
          id: r.id,
          name: r.name,
          packageName: r.packageName,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          screenCount: r.screenCount,
          stepCount: r.stepCount,
          sizeBytes: r.sizeBytes,
          thumbnailDataUrl: r.thumbnailDataUrl,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const totalBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);
      resolve({ items, totalBytes });
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error("Failed to list journeys"));
    };
  });
}

export async function deleteJourneyRecord(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      if (getLastActiveJourneyId() === id) {
        setLastActiveJourneyId(null);
      }
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to delete journey"));
    };
  });
}

export async function clearAllJourneyRecords(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      setLastActiveJourneyId(null);
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to clear journey history"));
    };
  });
}
