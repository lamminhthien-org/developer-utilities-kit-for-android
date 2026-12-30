import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useUiStore, type ToastItem } from "../store/ui";

const ICON_MAP: Record<ToastItem["kind"], typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const STYLE_MAP: Record<ToastItem["kind"], string> = {
  success:
    "border-emerald-500/30 bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100",
  error:
    "border-red-500/35 bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100",
  warning:
    "border-amber-500/35 bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100",
  info:
    "border-zinc-300/80 dark:border-zinc-700/80 bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100",
};

const ICON_COLOR: Record<ToastItem["kind"], string> = {
  success: "text-emerald-500",
  error: "text-red-500",
  warning: "text-amber-500",
  info: "text-sky-500",
};

export function ToastContainer() {
  const toasts = useUiStore((s) => s.toasts);
  const removeToast = useUiStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {toasts.map((toast) => {
        const Icon = ICON_MAP[toast.kind];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3 shadow-lg backdrop-blur-md transition-all ${STYLE_MAP[toast.kind]}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ICON_COLOR[toast.kind]}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold leading-tight">{toast.title}</p>
              {toast.message && (
                <p className="mt-1 break-words text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="rounded-md p-0.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
