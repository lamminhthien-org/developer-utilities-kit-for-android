import { create } from "zustand";
import type { AppPage } from "../lib/types";

export type Theme = "dark" | "light";

export type ToastKind = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  message?: string;
}

const THEME_STORAGE_KEY = "droiddeck-theme";

function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return "dark";
}

function applyThemeClass(theme: Theme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

const initialTheme = getInitialTheme();
applyThemeClass(initialTheme);

interface UiState {
  page: AppPage;
  theme: Theme;
  toasts: ToastItem[];
  setPage: (page: AppPage) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  addToast: (toast: Omit<ToastItem, "id">, durationMs?: number) => void;
  removeToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  page: "devices",
  theme: initialTheme,
  toasts: [],

  setPage: (page) => set({ page }),

  setTheme: (theme) => {
    applyThemeClass(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next: Theme = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },

  addToast: (toast, durationMs = 4000) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-4), { ...toast, id }],
    }));
    if (durationMs > 0) {
      window.setTimeout(() => {
        get().removeToast(id);
      }, durationMs);
    }
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

export function formatError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return "Unexpected error";
  }
}
