import { create } from "zustand";
import type { ScrcpyConfig } from "../lib/types";

export type ScrcpyPresetId =
  | "balanced"
  | "low-latency"
  | "high-quality"
  | "screen-off"
  | "custom";

export interface ScrcpyPreset {
  id: Exclude<ScrcpyPresetId, "custom">;
  label: string;
  description: string;
  config: Omit<ScrcpyConfig, "serial" | "recordPath" | "windowTitle">;
}

export const SCRCPY_PRESETS: ScrcpyPreset[] = [
  {
    id: "balanced",
    label: "Balanced",
    description: "1280px · 60fps · 8M",
    config: {
      maxSize: 1280,
      maxFps: 60,
      videoBitRate: "8M",
      noAudio: false,
      alwaysOnTop: false,
      turnScreenOff: false,
      stayAwake: true,
      showTouches: false,
      borderless: false,
    },
  },
  {
    id: "low-latency",
    label: "Low Latency",
    description: "960px · 60fps · 4M · No audio",
    config: {
      maxSize: 960,
      maxFps: 60,
      videoBitRate: "4M",
      noAudio: true,
      alwaysOnTop: false,
      turnScreenOff: false,
      stayAwake: true,
      showTouches: false,
      borderless: false,
    },
  },
  {
    id: "high-quality",
    label: "High Quality",
    description: "Native · 60fps · 16M",
    config: {
      maxSize: null,
      maxFps: 60,
      videoBitRate: "16M",
      noAudio: false,
      alwaysOnTop: false,
      turnScreenOff: false,
      stayAwake: true,
      showTouches: false,
      borderless: false,
    },
  },
  {
    id: "screen-off",
    label: "Screen Off",
    description: "1280px · 60fps · Device dark",
    config: {
      maxSize: 1280,
      maxFps: 60,
      videoBitRate: "8M",
      noAudio: true,
      alwaysOnTop: true,
      turnScreenOff: true,
      stayAwake: true,
      showTouches: false,
      borderless: false,
    },
  },
];

export type ScrcpyOptions = Omit<ScrcpyConfig, "serial">;

const defaultScrcpyOptions: ScrcpyOptions = {
  ...SCRCPY_PRESETS[0].config,
  recordPath: null,
  windowTitle: null,
};

interface SettingsState {
  scrcpyPreset: ScrcpyPresetId;
  scrcpyOptions: ScrcpyOptions;
  applyPreset: (presetId: Exclude<ScrcpyPresetId, "custom">) => void;
  updateScrcpyOptions: (patch: Partial<ScrcpyOptions>) => void;
  resetScrcpyOptions: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  scrcpyPreset: "balanced",
  scrcpyOptions: defaultScrcpyOptions,

  applyPreset: (presetId) => {
    const preset = SCRCPY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    set((state) => ({
      scrcpyPreset: presetId,
      scrcpyOptions: {
        ...state.scrcpyOptions,
        ...preset.config,
      },
    }));
  },

  updateScrcpyOptions: (patch) =>
    set((state) => ({
      scrcpyPreset: "custom",
      scrcpyOptions: {
        ...state.scrcpyOptions,
        ...patch,
      },
    })),

  resetScrcpyOptions: () =>
    set({
      scrcpyPreset: "balanced",
      scrcpyOptions: defaultScrcpyOptions,
    }),
}));
