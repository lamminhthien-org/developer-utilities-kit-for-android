import { useCallback, useEffect, useMemo, useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowUp,
  ChevronRight,
  Copy,
  Download,
  File as FileIcon,
  FileCode,
  FileQuestion,
  Folder,
  FolderOpen,
  HardDrive,
  Link2,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type {
  AppPackage,
  DeviceFileEntry,
  FilePreviewResult,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type ExplorerMode = "device" | "sandbox";

const DEVICE_SHORTCUTS: Array<{ label: string; path: string }> = [
  { label: "/sdcard", path: "/sdcard" },
  { label: "Download", path: "/sdcard/Download" },
  { label: "DCIM", path: "/sdcard/DCIM" },
  { label: "Documents", path: "/sdcard/Documents" },
  { label: "/data/local/tmp", path: "/data/local/tmp" },
];

const SANDBOX_SHORTCUTS: Array<{ label: string; path: string }> = [
  { label: ". (root)", path: "." },
  { label: "shared_prefs", path: "shared_prefs" },
  { label: "databases", path: "databases" },
  { label: "files", path: "files" },
  { label: "cache", path: "cache" },
];

const DEFAULT_PREVIEW_MAX_BYTES = 256 * 1024;

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getParentPath(currentPath: string, mode: ExplorerMode): string {
  const trimmed = currentPath.trim();
  if (mode === "sandbox") {
    if (!trimmed || trimmed === "." || trimmed === "./") return ".";
    const clean = trimmed.replace(/\/+$/, "");
    const idx = clean.lastIndexOf("/");
    if (idx <= 0) return clean.startsWith("/") ? "/" : ".";
    return clean.slice(0, idx);
  }
  if (!trimmed || trimmed === "/") return "/";
  const clean = trimmed.replace(/\/+$/, "");
  const idx = clean.lastIndexOf("/");
  if (idx <= 0) return "/";
  return clean.slice(0, idx);
}

function getBreadcrumbs(
  currentPath: string,
  mode: ExplorerMode,
): Array<{ label: string; path: string }> {
  if (mode === "sandbox") {
    const trimmed = currentPath.trim().replace(/^\/+|\/+$/g, "");
    const crumbs: Array<{ label: string; path: string }> = [
      { label: "app root", path: "." },
    ];
    if (!trimmed || trimmed === ".") return crumbs;
    const parts = trimmed.split("/").filter((p) => p && p !== ".");
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      crumbs.push({ label: part, path: acc });
    }
    return crumbs;
  }

  const parts = currentPath.split("/").filter(Boolean);
  const crumbs: Array<{ label: string; path: string }> = [
    { label: "/", path: "/" },
  ];
  let acc = "";
  for (const part of parts) {
    acc = `${acc}/${part}`;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

function detectFileKind(name: string): "xml" | "json" | "text" | "other" {
  const lower = name.toLowerCase();
  if (lower.endsWith(".xml") || lower.endsWith(".html") || lower.endsWith(".svg")) {
    return "xml";
  }
  if (lower.endsWith(".json") || lower.endsWith(".jsonl")) {
    return "json";
  }
  if (
    lower.endsWith(".txt") ||
    lower.endsWith(".log") ||
    lower.endsWith(".properties") ||
    lower.endsWith(".conf") ||
    lower.endsWith(".cfg") ||
    lower.endsWith(".ini") ||
    lower.endsWith(".csv") ||
    lower.endsWith(".md") ||
    lower.endsWith(".sh")
  ) {
    return "text";
  }
  return "other";
}

function formatPreviewContent(name: string, content: string): string {
  if (name.toLowerCase().endsWith(".json")) {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content;
    }
  }
  return content;
}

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

  // Load installed apps for sandbox mode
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
      addToast({
        kind: "error",
        title: "Failed to load apps",
        message: formatError(err),
      });
    } finally {
      setLoadingApps(false);
    }
  }, [activeSerial, includeSystemApps, addToast]);

  useEffect(() => {
    if (mode === "sandbox") {
      void loadApps();
    }
  }, [mode, loadApps]);

  // Load directory listing
  const loadDirectory = useCallback(
    async (targetPath?: string) => {
      const pathToLoad = targetPath ?? currentPath;
      if (!activeSerial) {
        setEntries([]);
        setListError(null);
        setNotDebuggable(false);
        return;
      }
      if (mode === "sandbox" && !selectedPackage) {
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
    if (!q) return entries;
    return entries.filter((e) => e.name.toLowerCase().includes(q));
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
      const res = await api.pullDeviceFile(
        activeSerial,
        entry.path,
        destPath,
        effectivePackage,
      );
      if (res.success) {
        addToast({
          kind: "success",
          title: `Pulled ${entry.name}`,
          message: res.message,
        });
      } else {
        addToast({
          kind: "error",
          title: `Failed to pull ${entry.name}`,
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Pull failed",
        message: formatError(err),
      });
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
      const remoteTarget =
        currentPath === "/" ? `/${filename}` : `${currentPath}/${filename}`;

      setPushing(true);
      const res = await api.pushDeviceFile(activeSerial, selected, remoteTarget);
      if (res.success) {
        addToast({
          kind: "success",
          title: `Pushed ${filename}`,
          message: `Saved to ${remoteTarget}`,
        });
        void loadDirectory(currentPath);
      } else {
        addToast({
          kind: "error",
          title: "Push failed",
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Push failed",
        message: formatError(err),
      });
    } finally {
      setPushing(false);
    }
  };

  const handleDelete = async (entry: DeviceFileEntry) => {
    if (!activeSerial) return;
    setDeletingPath(entry.path);
    setConfirmDeletePath(null);
    try {
      const res = await api.deleteDeviceFile(
        activeSerial,
        entry.path,
        effectivePackage,
      );
      if (res.success) {
        addToast({
          kind: "success",
          title: `Deleted ${entry.name}`,
        });
        if (selectedEntry?.path === entry.path) {
          setSelectedEntry(null);
          setPreview(null);
          setPreviewError(null);
        }
        void loadDirectory(currentPath);
      } else {
        addToast({
          kind: "error",
          title: `Failed to delete ${entry.name}`,
          message: res.message,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Delete failed",
        message: formatError(err),
      });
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

  const fileKind = selectedEntry ? detectFileKind(selectedEntry.name) : "other";
  const shortcuts = mode === "device" ? DEVICE_SHORTCUTS : SANDBOX_SHORTCUTS;
  const canGoUp =
    mode === "device" ? currentPath !== "/" : currentPath !== "." && currentPath !== "/";

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <FolderOpen className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              File Explorer &amp; App Sandbox
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Browse device storage or inspect debuggable app sandboxes via <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-zinc-800">run-as</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setMode("device")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                mode === "device"
                  ? "bg-emerald-500 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Device Storage
            </button>
            <button
              type="button"
              onClick={() => setMode("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                mode === "sandbox"
                  ? "bg-emerald-500 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              App Sandbox
            </button>
          </div>

          {mode === "device" && (
            <button
              type="button"
              onClick={() => void handlePush()}
              disabled={!activeSerial || pushing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
            >
              {pushing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              Push File
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadDirectory(currentPath)}
            disabled={!activeSerial || loadingList || (mode === "sandbox" && !selectedPackage)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* No active device */}
      {!activeSerial && (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
          Connect and select an Android device to browse files.
        </div>
      )}

      {/* App Sandbox selector row */}
      {activeSerial && mode === "sandbox" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex min-w-[260px] flex-1 items-center gap-2">
            <span className="shrink-0 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Package:
            </span>
            <AppSelector
              apps={apps}
              value={selectedPackage}
              onChange={(pkg) => {
                setSelectedPackage(pkg);
                setSandboxPath(".");
                setPathInput(".");
              }}
              disabled={loadingApps}
              allLabel="Select an app…"
              placeholder="Search installed packages…"
              className="w-full max-w-md"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={includeSystemApps}
              onChange={(e) => setIncludeSystemApps(e.target.checked)}
              className="rounded border-zinc-300 accent-emerald-600 dark:border-zinc-700"
            />
            Include system apps
          </label>
          <button
            type="button"
            onClick={() => void loadApps()}
            disabled={loadingApps}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3 w-3 ${loadingApps ? "animate-spin" : ""}`} />
            Reload Apps
          </button>
        </div>
      )}

      {/* Shortcuts & Path Bar */}
      {activeSerial && (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          {/* Quick shortcut pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-zinc-400">
              Shortcuts:
            </span>
            {shortcuts.map((sc) => {
              const active = currentPath === sc.path;
              return (
                <button
                  key={sc.path}
                  type="button"
                  disabled={mode === "sandbox" && !selectedPackage}
                  onClick={() => handleNavigate(sc.path)}
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] transition-colors disabled:opacity-40 ${
                    active
                      ? "bg-emerald-500/15 font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>

          {/* Manual path input + Up + Go */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleNavigate(pathInput);
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => handleNavigate(getParentPath(currentPath, mode))}
              disabled={!canGoUp || (mode === "sandbox" && !selectedPackage)}
              title="Go up one directory"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <input
              type="text"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              disabled={mode === "sandbox" && !selectedPackage}
              placeholder={mode === "device" ? "/sdcard" : ". or shared_prefs"}
              className="h-8 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={mode === "sandbox" && !selectedPackage}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Go
            </button>
          </form>

          {/* Breadcrumbs */}
          <div className="flex flex-wrap items-center gap-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={`${crumb.path}-${idx}`} className="inline-flex items-center gap-0.5">
                  {idx > 0 && <ChevronRight className="h-3 w-3 text-zinc-400" />}
                  <button
                    type="button"
                    disabled={isLast || (mode === "sandbox" && !selectedPackage)}
                    onClick={() => handleNavigate(crumb.path)}
                    className={`rounded px-1 py-0.5 font-mono transition-colors ${
                      isLast
                        ? "font-semibold text-zinc-900 dark:text-zinc-100"
                        : "hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    }`}
                  >
                    {crumb.label}
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Not Debuggable Warning Banner */}
      {notDebuggable && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">App is not debuggable</p>
            <p className="mt-0.5 opacity-90">
              {listError ??
                "Android restricts `run-as` to debuggable builds (android:debuggable=\"true\"). Select a debug build to inspect its private sandbox."}
            </p>
          </div>
        </div>
      )}

      {/* Generic List Error */}
      {listError && !notDebuggable && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          <span className="truncate font-mono">{listError}</span>
          <button
            type="button"
            onClick={() => setListError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-red-500/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Layout: File Table + Inline Preview */}
      {activeSerial && (
        <div className="grid min-h-[360px] min-w-0 flex-1 grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-12">
          {/* File Table */}
          <div className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-7 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter current folder…"
                  className="w-full rounded-md border border-zinc-200 bg-zinc-50 py-1 pl-7 pr-6 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <span className="shrink-0 text-[11px] text-zinc-500 dark:text-zinc-400">
                {filteredEntries.length} item{filteredEntries.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="flex-1 overflow-auto">
              {mode === "sandbox" && !selectedPackage ? (
                <div className="flex h-48 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                  <Package className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                  <p className="font-medium text-zinc-700 dark:text-zinc-300">
                    Select an app package
                  </p>
                  <p className="mt-1">
                    Choose a debuggable package above to browse its sandbox directories.
                  </p>
                </div>
              ) : loadingList ? (
                <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Listing {currentPath}…
                </div>
              ) : filteredEntries.length === 0 ? (
                <div className="flex h-44 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                  <Folder className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                  <p>
                    {notDebuggable
                      ? "Access blocked by Android (app not debuggable)."
                      : search
                        ? "No entries match your filter."
                        : "Directory is empty."}
                  </p>
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-zinc-50 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:bg-zinc-950/90 dark:text-zinc-400">
                    <tr className="border-b border-zinc-200 dark:border-zinc-800">
                      <th className="px-3 py-2">Name</th>
                      <th className="hidden px-2 py-2 sm:table-cell">Size</th>
                      <th className="hidden px-2 py-2 md:table-cell">Perms</th>
                      <th className="hidden px-2 py-2 xl:table-cell">Modified</th>
                      <th className="px-2 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {filteredEntries.map((entry) => {
                      const isSelected = selectedEntry?.path === entry.path;
                      const isPulling = pullingPath === entry.path;
                      const isDeleting = deletingPath === entry.path;
                      const isConfirmingDelete = confirmDeletePath === entry.path;

                      return (
                        <tr
                          key={entry.path}
                          className={`group transition-colors ${
                            isSelected
                              ? "bg-emerald-500/10 dark:bg-emerald-500/15"
                              : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                          }`}
                        >
                          <td className="max-w-[240px] px-3 py-2">
                            <button
                              type="button"
                              onClick={() => handleEntryClick(entry)}
                              className="flex w-full items-center gap-2 text-left"
                              title={entry.path}
                            >
                              {entry.isDir ? (
                                <Folder className="h-4 w-4 shrink-0 text-amber-500" />
                              ) : entry.isSymlink ? (
                                <Link2 className="h-4 w-4 shrink-0 text-sky-500" />
                              ) : (
                                <FileIcon className="h-4 w-4 shrink-0 text-zinc-400" />
                              )}
                              <span
                                className={`truncate font-mono text-[11px] ${
                                  entry.isDir
                                    ? "font-medium text-zinc-900 dark:text-zinc-100"
                                    : "text-zinc-700 dark:text-zinc-200"
                                }`}
                              >
                                {entry.name}
                              </span>
                            </button>
                          </td>
                          <td className="hidden whitespace-nowrap px-2 py-2 font-mono text-[11px] text-zinc-500 sm:table-cell dark:text-zinc-400">
                            {entry.isDir ? "—" : formatBytes(entry.sizeBytes)}
                          </td>
                          <td className="hidden whitespace-nowrap px-2 py-2 font-mono text-[10px] text-zinc-500 md:table-cell dark:text-zinc-400">
                            {entry.permissions}
                          </td>
                          <td className="hidden whitespace-nowrap px-2 py-2 font-mono text-[10px] text-zinc-400 xl:table-cell">
                            {entry.modified}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              {!entry.isDir && (
                                <button
                                  type="button"
                                  onClick={() => void handlePull(entry)}
                                  disabled={isPulling}
                                  title="Pull file to computer"
                                  className="rounded p-1 text-zinc-500 hover:bg-zinc-200 hover:text-emerald-600 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-emerald-400"
                                >
                                  {isPulling ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Download className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDelete(entry)}
                                    disabled={isDeleting}
                                    className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-red-500"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePath(null)}
                                    className="rounded px-1 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePath(entry.path)}
                                  disabled={isDeleting}
                                  title="Delete"
                                  className="rounded p-1 text-zinc-400 hover:bg-red-100 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Inline File Preview Pane */}
          <div className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-5 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <div className="flex min-w-0 items-center gap-1.5">
                <FileCode className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span className="truncate font-mono text-zinc-800 dark:text-zinc-200">
                  {selectedEntry ? selectedEntry.name : "File Preview"}
                </span>
                {preview && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                      preview.isBinary
                        ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        : fileKind === "xml"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                          : fileKind === "json"
                            ? "bg-sky-500/15 text-sky-700 dark:text-sky-400"
                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {preview.isBinary ? "BINARY" : fileKind === "other" ? "TEXT" : fileKind}
                  </span>
                )}
              </div>

              {selectedEntry && !selectedEntry.isDir && (
                <div className="flex shrink-0 items-center gap-1">
                  {preview && !preview.isBinary && preview.content && (
                    <button
                      type="button"
                      onClick={() => void handleCopyPreview()}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePull(selectedEntry)}
                    disabled={pullingPath === selectedEntry.path}
                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {pullingPath === selectedEntry.path ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    Pull
                  </button>
                </div>
              )}
            </div>

            {!selectedEntry ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-zinc-400">
                <FileCode className="mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-700" />
                <p>Select a file to preview its contents (up to 256 KB).</p>
              </div>
            ) : loadingPreview ? (
              <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Reading {selectedEntry.name}…
              </div>
            ) : previewError ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-red-500">
                <AlertTriangle className="mb-2 h-5 w-5" />
                <p className="font-mono break-all">{previewError}</p>
              </div>
            ) : preview?.isBinary ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                <FileQuestion className="mb-2 h-7 w-7 text-zinc-300 dark:text-zinc-700" />
                <p className="font-medium text-zinc-700 dark:text-zinc-300">
                  Binary file ({formatBytes(preview.sizeBytes)})
                </p>
                <p className="mt-1">
                  Inline preview is unavailable for binary files (SQLite DBs, images, APKs). Use Pull to inspect locally.
                </p>
                <button
                  type="button"
                  onClick={() => void handlePull(selectedEntry)}
                  disabled={pullingPath === selectedEntry.path}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Pull File
                </button>
              </div>
            ) : preview ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3 py-1 text-[10px] text-zinc-500 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-400">
                  <span className="truncate font-mono" title={preview.path}>
                    {preview.path}
                  </span>
                  <span className="shrink-0 font-mono">
                    {formatBytes(preview.sizeBytes)}
                    {preview.truncated ? " · truncated at 256 KB" : ""}
                  </span>
                </div>
                <pre className="flex-1 overflow-auto whitespace-pre bg-zinc-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                  {displayedContent || "(empty file)"}
                </pre>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
