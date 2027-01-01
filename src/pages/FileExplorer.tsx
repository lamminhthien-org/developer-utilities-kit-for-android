import { useCallback, useEffect, useMemo, useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { AlertTriangle, X } from "lucide-react";
import { ExplorerHeader } from "../components/file-explorer/ExplorerHeader";
import { FilePreviewPane } from "../components/file-explorer/FilePreviewPane";
import { FileTable } from "../components/file-explorer/FileTable";
import { PathBar } from "../components/file-explorer/PathBar";
import {
  DEFAULT_PREVIEW_MAX_BYTES,
  DEVICE_SHORTCUTS,
  SANDBOX_SHORTCUTS,
  formatPreviewContent,
  getBreadcrumbs,
  type ExplorerMode,
} from "../components/file-explorer/utils";
import { api } from "../lib/tauri";
import type {
  AppPackage,
  DeviceFileEntry,
  FilePreviewResult,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

export function FileExplorerPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [mode, setMode] = useState<ExplorerMode>("device");
  const [devicePath, setDevicePath] = useState("/sdcard");
  const [sandboxPath, setSandboxPath] = useState(".");
  const [pathInput, setPathInput] = useState("/sdcard");

  const [apps, setApps] = useState<AppPackage[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [includeSystemApps, setIncludeSystemApps] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);

  const [entries, setEntries] = useState<DeviceFileEntry[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [notDebuggable, setNotDebuggable] = useState(false);
  const [search, setSearch] = useState("");

  const [selectedEntry, setSelectedEntry] = useState<DeviceFileEntry | null>(null);
  const [preview, setPreview] = useState<FilePreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [pushing, setPushing] = useState(false);
  const [pullingPath, setPullingPath] = useState<string | null>(null);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  const currentPath = mode === "device" ? devicePath : sandboxPath;
  const effectivePackage = mode === "sandbox" ? selectedPackage : null;

  const setCurrentPath = useCallback(
    (next: string) => {
      if (mode === "device") {
        setDevicePath(next);
      } else {
        setSandboxPath(next);
      }
      setPathInput(next);
    },
    [mode],
  );

  useEffect(() => {
    setPathInput(currentPath);
  }, [currentPath]);

  const loadApps = useCallback(async () => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    setLoadingApps(true);
    try {
      const list = await api.listApps(activeSerial, includeSystemApps);
      setApps(list);
    } catch (err) {
      addToast({ kind: "error", title: "Failed to load apps", message: formatError(err) });
    } finally {
      setLoadingApps(false);
    }
  }, [activeSerial, includeSystemApps, addToast]);

  useEffect(() => {
    if (mode === "sandbox") {
      void loadApps();
    }
  }, [mode, loadApps]);

  const loadDirectory = useCallback(
    async (targetPath?: string) => {
      const pathToLoad = targetPath ?? currentPath;
      if (!activeSerial || (mode === "sandbox" && !selectedPackage)) {
        setEntries([]);
        setListError(null);
        setNotDebuggable(false);
        return;
      }

      setLoadingList(true);
      setListError(null);
      setNotDebuggable(false);
      setConfirmDeletePath(null);

      try {
        const res = await api.listDeviceFiles(
          activeSerial,
          pathToLoad,
          mode === "sandbox" ? selectedPackage : null,
        );
        if (mode === "device") {
          setDevicePath(res.path);
        } else {
          setSandboxPath(res.path);
        }
        setPathInput(res.path);
        setEntries(res.entries);
        setNotDebuggable(res.notDebuggable);
        setListError(res.error);
        setSelectedEntry((prev) =>
          prev && res.entries.some((e) => e.path === prev.path) ? prev : null,
        );
      } catch (err) {
        setEntries([]);
        setListError(formatError(err));
      } finally {
        setLoadingList(false);
      }
    },
    [activeSerial, currentPath, mode, selectedPackage],
  );

  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    setSelectedEntry(null);
    void loadDirectory(currentPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSerial, mode, selectedPackage]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries;
  }, [entries, search]);

  const breadcrumbs = useMemo(
    () => getBreadcrumbs(currentPath, mode),
    [currentPath, mode],
  );

  const handleNavigate = (targetPath: string) => {
    setCurrentPath(targetPath);
    setSelectedEntry(null);
    setPreview(null);
    setPreviewError(null);
    void loadDirectory(targetPath);
  };

  const handleLoadPreview = async (entry: DeviceFileEntry) => {
    if (!activeSerial) return;
    setSelectedEntry(entry);
    setPreview(null);
    setPreviewError(null);
    setLoadingPreview(true);
    try {
      const res = await api.readDeviceFilePreview(
        activeSerial,
        entry.path,
        effectivePackage,
        DEFAULT_PREVIEW_MAX_BYTES,
      );
      setPreview(res);
    } catch (err) {
      setPreviewError(formatError(err));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleEntryClick = (entry: DeviceFileEntry) => {
    if (entry.isDir) {
      handleNavigate(entry.path);
    } else {
      void handleLoadPreview(entry);
    }
  };

  const handlePull = async (entry: DeviceFileEntry) => {
    if (!activeSerial) return;
    try {
      const destPath = await saveDialog({
        title: `Save ${entry.name}`,
        defaultPath: entry.name,
      });
      if (!destPath) return;
      setPullingPath(entry.path);
      const res = await api.pullDeviceFile(activeSerial, entry.path, destPath, effectivePackage);
      addToast({
        kind: res.success ? "success" : "error",
        title: res.success ? `Pulled ${entry.name}` : `Failed to pull ${entry.name}`,
        message: res.message,
      });
    } catch (err) {
      addToast({ kind: "error", title: "Pull failed", message: formatError(err) });
    } finally {
      setPullingPath(null);
    }
  };

  const handlePush = async () => {
    if (!activeSerial || mode !== "device") return;
    try {
      const selected = await openDialog({
        title: `Push file to ${currentPath}`,
        multiple: false,
        directory: false,
      });
      if (!selected || Array.isArray(selected)) return;
      const filename = selected.split(/[/\\]/).pop() ?? "file";
      const remoteTarget = currentPath === "/" ? `/${filename}` : `${currentPath}/${filename}`;

      setPushing(true);
      const res = await api.pushDeviceFile(activeSerial, selected, remoteTarget);
      if (res.success) {
        addToast({ kind: "success", title: `Pushed ${filename}`, message: `Saved to ${remoteTarget}` });
        void loadDirectory(currentPath);
      } else {
        addToast({ kind: "error", title: "Push failed", message: res.message });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Push failed", message: formatError(err) });
    } finally {
      setPushing(false);
    }
  };

  const handleDelete = async (entry: DeviceFileEntry) => {
    if (!activeSerial) return;
    setDeletingPath(entry.path);
    setConfirmDeletePath(null);
    try {
      const res = await api.deleteDeviceFile(activeSerial, entry.path, effectivePackage);
      if (res.success) {
        addToast({ kind: "success", title: `Deleted ${entry.name}` });
        if (selectedEntry?.path === entry.path) {
          setSelectedEntry(null);
          setPreview(null);
          setPreviewError(null);
        }
        void loadDirectory(currentPath);
      } else {
        addToast({ kind: "error", title: `Failed to delete ${entry.name}`, message: res.message });
      }
    } catch (err) {
      addToast({ kind: "error", title: "Delete failed", message: formatError(err) });
    } finally {
      setDeletingPath(null);
    }
  };

  const handleCopyPreview = async () => {
    if (!preview?.content) return;
    try {
      await navigator.clipboard.writeText(preview.content);
      addToast({ kind: "success", title: "Copied file content" });
    } catch {
      addToast({ kind: "error", title: "Failed to copy content" });
    }
  };

  const displayedContent = useMemo(() => {
    if (!preview || preview.isBinary || !selectedEntry) return "";
    return formatPreviewContent(selectedEntry.name, preview.content);
  }, [preview, selectedEntry]);

  const shortcuts = mode === "device" ? DEVICE_SHORTCUTS : SANDBOX_SHORTCUTS;
  const canGoUp = mode === "device" ? currentPath !== "/" : currentPath !== "." && currentPath !== "/";

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      <ExplorerHeader
        activeSerial={activeSerial}
        mode={mode}
        onModeChange={setMode}
        pushing={pushing}
        onPush={() => void handlePush()}
        loadingList={loadingList}
        onRefresh={() => void loadDirectory(currentPath)}
        apps={apps}
        loadingApps={loadingApps}
        includeSystemApps={includeSystemApps}
        onIncludeSystemAppsChange={setIncludeSystemApps}
        selectedPackage={selectedPackage}
        onSelectPackage={(pkg) => {
          setSelectedPackage(pkg);
          setSandboxPath(".");
          setPathInput(".");
        }}
        onReloadApps={() => void loadApps()}
      />

      {activeSerial && (
        <PathBar
          mode={mode}
          currentPath={currentPath}
          pathInput={pathInput}
          onPathInputChange={setPathInput}
          onNavigate={handleNavigate}
          selectedPackage={selectedPackage}
          canGoUp={canGoUp}
          breadcrumbs={breadcrumbs}
          shortcuts={shortcuts}
        />
      )}

      {notDebuggable && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">App is not debuggable</p>
            <p className="mt-0.5 opacity-90">
              {listError ?? "Android restricts `run-as` to debuggable builds (android:debuggable=\"true\"). Select a debug build to inspect its private sandbox."}
            </p>
          </div>
        </div>
      )}

      {listError && !notDebuggable && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          <span className="truncate font-mono">{listError}</span>
          <button type="button" onClick={() => setListError(null)} className="shrink-0 rounded p-0.5 hover:bg-red-500/15">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {activeSerial && (
        <div className="grid min-h-[360px] min-w-0 flex-1 grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-12">
          <FileTable
            mode={mode}
            currentPath={currentPath}
            selectedPackage={selectedPackage}
            loadingList={loadingList}
            notDebuggable={notDebuggable}
            search={search}
            onSearchChange={setSearch}
            entries={filteredEntries}
            selectedEntry={selectedEntry}
            pullingPath={pullingPath}
            deletingPath={deletingPath}
            confirmDeletePath={confirmDeletePath}
            onConfirmDeleteChange={setConfirmDeletePath}
            onEntryClick={handleEntryClick}
            onPull={(entry) => void handlePull(entry)}
            onDelete={(entry) => void handleDelete(entry)}
          />
          <FilePreviewPane
            selectedEntry={selectedEntry}
            preview={preview}
            loadingPreview={loadingPreview}
            previewError={previewError}
            displayedContent={displayedContent}
            pullingPath={pullingPath}
            onCopy={() => void handleCopyPreview()}
            onPull={(entry) => void handlePull(entry)}
          />
        </div>
      )}
    </div>
  );
}
