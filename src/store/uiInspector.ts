import { create } from "zustand";
import type { UiDebugFlags, UiSnapshot } from "../lib/types";

type Updater<T> = T | ((prev: T) => T);

function resolveUpdater<T>(updater: Updater<T>, prev: T): T {
  return typeof updater === "function"
    ? (updater as (current: T) => T)(prev)
    : updater;
}

interface UiInspectorState {
  snapshot: UiSnapshot | null;
  snapshotSerial: string | null;
  debugFlags: UiDebugFlags;
  selectedId: string | null;
  expandedIds: Set<string>;
  showOverlayBoxes: boolean;
  search: string;
  clickableOnly: boolean;
  setSnapshot: (snapshot: UiSnapshot | null, serial?: string | null) => void;
  setDebugFlags: (updater: Updater<UiDebugFlags>) => void;
  setSelectedId: (updater: Updater<string | null>) => void;
  setExpandedIds: (updater: Updater<Set<string>>) => void;
  setShowOverlayBoxes: (updater: Updater<boolean>) => void;
  setSearch: (updater: Updater<string>) => void;
  setClickableOnly: (updater: Updater<boolean>) => void;
  reset: () => void;
}

export const useUiInspectorStore = create<UiInspectorState>((set) => ({
  snapshot: null,
  snapshotSerial: null,
  debugFlags: {
    layoutBounds: false,
    overdraw: "false",
  },
  selectedId: null,
  expandedIds: new Set<string>(),
  showOverlayBoxes: true,
  search: "",
  clickableOnly: false,

  setSnapshot: (snapshot, serial) =>
    set((state) => ({
      snapshot,
      snapshotSerial: serial !== undefined ? serial : state.snapshotSerial,
    })),
  setDebugFlags: (updater) =>
    set((state) => ({ debugFlags: resolveUpdater(updater, state.debugFlags) })),
  setSelectedId: (updater) =>
    set((state) => ({ selectedId: resolveUpdater(updater, state.selectedId) })),
  setExpandedIds: (updater) =>
    set((state) => ({ expandedIds: resolveUpdater(updater, state.expandedIds) })),
  setShowOverlayBoxes: (updater) =>
    set((state) => ({
      showOverlayBoxes: resolveUpdater(updater, state.showOverlayBoxes),
    })),
  setSearch: (updater) =>
    set((state) => ({ search: resolveUpdater(updater, state.search) })),
  setClickableOnly: (updater) =>
    set((state) => ({
      clickableOnly: resolveUpdater(updater, state.clickableOnly),
    })),
  reset: () =>
    set({
      snapshot: null,
      snapshotSerial: null,
      selectedId: null,
      expandedIds: new Set<string>(),
      search: "",
      clickableOnly: false,
    }),
}));
