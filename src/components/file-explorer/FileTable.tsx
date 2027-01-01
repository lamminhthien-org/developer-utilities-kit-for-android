import {
  Download,
  File as FileIcon,
  Folder,
  Link2,
  Loader2,
  Package,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { DeviceFileEntry } from "../../lib/types";
import { formatBytes, type ExplorerMode } from "./utils";

interface FileTableProps {
  mode: ExplorerMode;
  currentPath: string;
  selectedPackage: string | null;
  loadingList: boolean;
  notDebuggable: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  entries: DeviceFileEntry[];
  selectedEntry: DeviceFileEntry | null;
  pullingPath: string | null;
  deletingPath: string | null;
  confirmDeletePath: string | null;
  onConfirmDeleteChange: (path: string | null) => void;
  onEntryClick: (entry: DeviceFileEntry) => void;
  onPull: (entry: DeviceFileEntry) => void;
  onDelete: (entry: DeviceFileEntry) => void;
}

export function FileTable({
  mode,
  currentPath,
  selectedPackage,
  loadingList,
  notDebuggable,
  search,
  onSearchChange,
  entries,
  selectedEntry,
  pullingPath,
  deletingPath,
  confirmDeletePath,
  onConfirmDeleteChange,
  onEntryClick,
  onPull,
  onDelete,
}: FileTableProps) {
  return (
    <div className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-7 lg:min-h-0 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter current folder…"
            className="w-full rounded-md border border-zinc-200 bg-zinc-50 py-1 pl-7 pr-6 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <span className="shrink-0 text-[11px] text-zinc-500 dark:text-zinc-400">
          {entries.length} item{entries.length === 1 ? "" : "s"}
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
        ) : entries.length === 0 ? (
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
              {entries.map((entry) => {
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
                        onClick={() => onEntryClick(entry)}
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
                            onClick={() => onPull(entry)}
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
                              onClick={() => onDelete(entry)}
                              disabled={isDeleting}
                              className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-red-500"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => onConfirmDeleteChange(null)}
                              className="rounded px-1 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onConfirmDeleteChange(entry.path)}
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
  );
}
