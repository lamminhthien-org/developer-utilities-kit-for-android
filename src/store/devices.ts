import { create } from "zustand";
import { api } from "../lib/tauri";
import type { DeviceInfo, EnvStatus, ScrcpySession } from "../lib/types";
import { formatError, useUiStore } from "./ui";

interface DevicesState {
  devices: DeviceInfo[];
  activeSerial: string | null;
  loading: boolean;
  trackerStarted: boolean;
  lastUpdated: number | null;
  envStatus: EnvStatus | null;
  envLoading: boolean;
  scrcpySessions: ScrcpySession[];

  setDevices: (devices: DeviceInfo[]) => void;
  setActiveSerial: (serial: string | null) => void;
  refreshDevices: (silent?: boolean) => Promise<void>;
  refreshDeviceInfo: (serial: string) => Promise<void>;
  checkEnv: (silent?: boolean) => Promise<EnvStatus | null>;
  refreshScrcpySessions: () => Promise<void>;
  getActiveDevice: () => DeviceInfo | null;
}

function pickBestSerial(
  devices: DeviceInfo[],
  current: string | null,
): string | null {
  if (current && devices.some((d) => d.serial === current)) {
    return current;
  }
  const online = devices.find((d) => d.state === "device");
  if (online) return online.serial;
  return devices[0]?.serial ?? null;
}

export const useDevicesStore = create<DevicesState>((set, get) => ({
  devices: [],
  activeSerial: null,
  loading: false,
  trackerStarted: false,
  lastUpdated: null,
  envStatus: null,
  envLoading: false,
  scrcpySessions: [],

  setDevices: (devices) => {
    set((state) => ({
      devices,
      activeSerial: pickBestSerial(devices, state.activeSerial),
      lastUpdated: Date.now(),
    }));
  },

  setActiveSerial: (serial) => set({ activeSerial: serial }),

  refreshDevices: async (silent = false) => {
    if (!silent) set({ loading: true });
    try {
      const devices = await api.listDevices();
      get().setDevices(devices);
    } catch (err) {
      if (!silent) {
        useUiStore.getState().addToast({
          kind: "error",
          title: "Failed to list devices",
          message: formatError(err),
        });
      }
    } finally {
      if (!silent) set({ loading: false });
    }
  },

  refreshDeviceInfo: async (serial) => {
    try {
      const info = await api.getDeviceInfo(serial);
      set((state) => ({
        devices: state.devices.map((d) => (d.serial === serial ? info : d)),
        lastUpdated: Date.now(),
      }));
    } catch (err) {
      useUiStore.getState().addToast({
        kind: "error",
        title: `Failed to refresh ${serial}`,
        message: formatError(err),
      });
    }
  },

  checkEnv: async (silent = false) => {
    if (!silent) set({ envLoading: true });
    try {
      const env = await api.checkEnvironment();
      set({ envStatus: env });
      return env;
    } catch (err) {
      if (!silent) {
        useUiStore.getState().addToast({
          kind: "error",
          title: "Environment check failed",
          message: formatError(err),
        });
      }
      return null;
    } finally {
      if (!silent) set({ envLoading: false });
    }
  },

  refreshScrcpySessions: async () => {
    try {
      const sessions = await api.listScrcpySessions();
      set({ scrcpySessions: sessions });
    } catch {
      // silent background refresh
    }
  },

  getActiveDevice: () => {
    const { devices, activeSerial } = get();
    if (!activeSerial) return null;
    return devices.find((d) => d.serial === activeSerial) ?? null;
  },
}));
