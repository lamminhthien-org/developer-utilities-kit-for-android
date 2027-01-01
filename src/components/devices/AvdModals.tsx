import { Loader2, X } from "lucide-react";
import type { AvdInfo } from "../../lib/types";

interface CloneAvdModalProps {
  cloneSource: AvdInfo;
  cloneName: string;
  busy: boolean;
  onChangeName: (name: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CloneAvdModal({
  cloneSource,
  cloneName,
  busy,
  onChangeName,
  onClose,
  onSubmit,
}: CloneAvdModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Clone AVD
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Create a duplicate of{" "}
          <span className="font-mono font-medium text-zinc-700 dark:text-zinc-200">
            {cloneSource.name}
          </span>
          .
        </p>
        <label className="mt-4 block text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
          New AVD Name
        </label>
        <input
          type="text"
          autoFocus
          value={cloneName}
          onChange={(e) => onChangeName(e.target.value)}
          placeholder="Pixel_8_API_35_copy"
          className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-3 w-3 animate-spin" />}
            Clone AVD
          </button>
        </div>
      </form>
    </div>
  );
}

interface ConfirmAvdActionModalProps {
  kind: "wipe" | "delete";
  avd: AvdInfo;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmAvdActionModal({
  kind,
  avd,
  busy,
  onClose,
  onConfirm,
}: ConfirmAvdActionModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {kind === "wipe" ? "Wipe AVD Data?" : "Delete AVD?"}
        </h3>
        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {kind === "wipe"
            ? `This will erase all user data and snapshots for `
            : `This will permanently remove `}
          <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
            {avd.name}
          </span>
          . This action cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
              kind === "wipe"
                ? "bg-amber-500 hover:bg-amber-600"
                : "bg-red-500 hover:bg-red-600"
            }`}
          >
            {busy && <Loader2 className="h-3 w-3 animate-spin" />}
            {kind === "wipe" ? "Wipe Data" : "Delete AVD"}
          </button>
        </div>
      </div>
    </div>
  );
}
