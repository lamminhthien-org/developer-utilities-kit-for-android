import { create } from "zustand";
import type {
  InputMappingEntry,
  OcrDetectionResult,
  UiDebugFlags,
  UiSnapshot,
} from "../lib/types";

type Updater<T> = T | ((prev: T) => T);
export type InspectorMode = "hierarchy" | "ocr";
export type OcrModelChoice = "latin" | "vietnamese";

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
  inspectorMode: InspectorMode;
  ocrModel: OcrModelChoice;
  ocrResult: OcrDetectionResult | null;
  selectedOcrId: string | null;
  ocrSearch: string;
  pickPointMode: boolean;
  inputMappings: InputMappingEntry[];
  setSnapshot: (snapshot: UiSnapshot | null, serial?: string | null) => void;
  setDebugFlags: (updater: Updater<UiDebugFlags>) => void;
  setSelectedId: (updater: Updater<string | null>) => void;
  setExpandedIds: (updater: Updater<Set<string>>) => void;
  setShowOverlayBoxes: (updater: Updater<boolean>) => void;
  setSearch: (updater: Updater<string>) => void;
  setClickableOnly: (updater: Updater<boolean>) => void;
  setInspectorMode: (mode: InspectorMode) => void;
  setOcrModel: (model: OcrModelChoice) => void;
  setOcrResult: (result: OcrDetectionResult | null) => void;
  setSelectedOcrId: (updater: Updater<string | null>) => void;
  setOcrSearch: (updater: Updater<string>) => void;
  setPickPointMode: (updater: Updater<boolean>) => void;
  addInputMapping: (entry: InputMappingEntry) => void;
  updateInputMappingLabel: (id: string, label: string) => void;
  removeInputMapping: (id: string) => void;
  clearInputMappings: () => void;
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
  inspectorMode: "hierarchy",
  ocrModel: "latin",
  ocrResult: null,
  selectedOcrId: null,
  ocrSearch: "",
  pickPointMode: false,
  inputMappings: [],

  setSnapshot: (snapshot, serial) =>
    set((state) => ({
      snapshot,
      snapshotSerial: serial !== undefined ? serial : state.snapshotSerial,
      ocrResult: null,
      selectedOcrId: null,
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
  setInspectorMode: (inspectorMode) => set({ inspectorMode }),
  setOcrModel: (ocrModel) => set({ ocrModel }),
  setOcrResult: (ocrResult) => set({ ocrResult, selectedOcrId: null }),
  setSelectedOcrId: (updater) =>
    set((state) => ({
      selectedOcrId: resolveUpdater(updater, state.selectedOcrId),
    })),
  setOcrSearch: (updater) =>
    set((state) => ({ ocrSearch: resolveUpdater(updater, state.ocrSearch) })),
  setPickPointMode: (updater) =>
    set((state) => ({
      pickPointMode: resolveUpdater(updater, state.pickPointMode),
    })),
  addInputMapping: (entry) =>
    set((state) => ({ inputMappings: [...state.inputMappings, entry] })),
  updateInputMappingLabel: (id, label) =>
    set((state) => ({
      inputMappings: state.inputMappings.map((item) =>
        item.id === id ? { ...item, label } : item,
      ),
    })),
  removeInputMapping: (id) =>
    set((state) => ({
      inputMappings: state.inputMappings.filter((item) => item.id !== id),
    })),
  clearInputMappings: () => set({ inputMappings: [] }),
  reset: () =>
    set({
      snapshot: null,
      snapshotSerial: null,
      selectedId: null,
      expandedIds: new Set<string>(),
      search: "",
      clickableOnly: false,
      ocrResult: null,
      selectedOcrId: null,
      ocrSearch: "",
      pickPointMode: false,
      inputMappings: [],
    }),
}));
