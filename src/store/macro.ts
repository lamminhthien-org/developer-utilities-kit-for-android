import { create } from "zustand";
import type {
  MacroAction,
  MacroPlaybackEvent,
  MacroScript,
} from "../lib/types";

function createEmptyScript(): MacroScript {
  return {
    id: `macro-${Date.now()}`,
    name: "New Macro",
    description: null,
    screenWidth: 1080,
    screenHeight: 2400,
    createdAt: new Date().toISOString(),
    actions: [],
  };
}

interface MacroState {
  script: MacroScript;
  isRecording: boolean;
  isPlaying: boolean;
  loops: number;
  speed: number;
  playbackEvent: MacroPlaybackEvent | null;

  setScript: (script: MacroScript) => void;
  resetScript: () => void;
  setName: (name: string) => void;
  setDescription: (description: string) => void;
  setIsRecording: (recording: boolean) => void;
  setIsPlaying: (playing: boolean) => void;
  setLoops: (loops: number) => void;
  setSpeed: (speed: number) => void;
  setPlaybackEvent: (event: MacroPlaybackEvent | null) => void;

  addAction: (action: MacroAction) => void;
  addActions: (actions: MacroAction[]) => void;
  updateAction: (index: number, action: MacroAction) => void;
  duplicateAction: (index: number) => void;
  removeAction: (index: number) => void;
  clearActions: () => void;
  moveAction: (index: number, direction: -1 | 1) => void;
  setScreenSize: (width: number, height: number) => void;
}

export const useMacroStore = create<MacroState>((set) => ({
  script: createEmptyScript(),
  isRecording: false,
  isPlaying: false,
  loops: 1,
  speed: 1.0,
  playbackEvent: null,

  setScript: (script) => set({ script }),
  resetScript: () => set({ script: createEmptyScript(), playbackEvent: null }),
  setName: (name) =>
    set((state) => ({ script: { ...state.script, name } })),
  setDescription: (description) =>
    set((state) => ({
      script: { ...state.script, description: description || null },
    })),
  setIsRecording: (isRecording) => set({ isRecording }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setLoops: (loops) => set({ loops: Math.max(1, Math.min(999, loops)) }),
  setSpeed: (speed) => set({ speed: Math.max(0.5, Math.min(2.0, speed)) }),
  setPlaybackEvent: (playbackEvent) => set({ playbackEvent }),

  addAction: (action) =>
    set((state) => ({
      script: {
        ...state.script,
        actions: [...state.script.actions, action],
      },
    })),

  addActions: (actions) =>
    set((state) => ({
      script: {
        ...state.script,
        actions: [...state.script.actions, ...actions],
      },
    })),

  updateAction: (index, action) =>
    set((state) => {
      const next = [...state.script.actions];
      if (index < 0 || index >= next.length) return state;
      next[index] = action;
      return { script: { ...state.script, actions: next } };
    }),

  duplicateAction: (index) =>
    set((state) => {
      const next = [...state.script.actions];
      if (index < 0 || index >= next.length) return state;
      next.splice(index + 1, 0, { ...next[index] });
      return { script: { ...state.script, actions: next } };
    }),

  removeAction: (index) =>
    set((state) => ({
      script: {
        ...state.script,
        actions: state.script.actions.filter((_, i) => i !== index),
      },
    })),

  clearActions: () =>
    set((state) => ({
      script: { ...state.script, actions: [] },
      playbackEvent: null,
    })),

  setScreenSize: (width, height) =>
    set((state) => ({
      script: { ...state.script, screenWidth: width, screenHeight: height },
    })),

  moveAction: (index, direction) =>
    set((state) => {
      const target = index + direction;
      const list = [...state.script.actions];
      if (target < 0 || target >= list.length) return state;
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return { script: { ...state.script, actions: list } };
    }),
}));
