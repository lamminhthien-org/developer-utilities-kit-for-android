import {
  ChevronLeft,
  Home,
  LayoutGrid,
  Power,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";

export const RESOLUTION_PRESETS = ["1080x2400", "720x1600", "1440x3200"];
export const BITRATE_OPTIONS = ["2M", "4M", "8M", "12M", "16M", "24M"];

export const SCRCPY_TOGGLES: Array<{
  key:
    | "noAudio"
    | "alwaysOnTop"
    | "turnScreenOff"
    | "stayAwake"
    | "showTouches"
    | "borderless";
  label: string;
}> = [
  { key: "noAudio", label: "No Audio" },
  { key: "alwaysOnTop", label: "Always on Top" },
  { key: "turnScreenOff", label: "Turn Screen Off" },
  { key: "stayAwake", label: "Stay Awake" },
  { key: "showTouches", label: "Show Touches" },
  { key: "borderless", label: "Borderless" },
];

export const HARDWARE_KEYS = [
  { label: "Back", keycode: 4, icon: ChevronLeft },
  { label: "Home", keycode: 3, icon: Home },
  { label: "Recents", keycode: 187, icon: LayoutGrid },
  { label: "Power", keycode: 26, icon: Power },
  { label: "Vol +", keycode: 24, icon: Volume2 },
  { label: "Vol −", keycode: 25, icon: Volume1 },
  { label: "Wakeup", keycode: 224, icon: Sun },
  { label: "Mute", keycode: 164, icon: VolumeX },
];
