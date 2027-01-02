export type AudioThemeId =
  | "none"
  | "inspired"
  | "carefree"
  | "wallpaper"
  | "lobby-time"
  | "tech-live"
  | "custom";

export interface AudioThemePreset {
  id: Exclude<AudioThemeId, "none" | "custom">;
  label: string;
  mood: string;
  trackTitle: string;
  artist: string;
  license: string;
  src: string;
}

export interface JourneyAudioConfig {
  themeId: AudioThemeId;
  /** Playback & export volume from 0 to 1. */
  volume: number;
  /** Object URL for user-uploaded custom audio file. */
  customUrl?: string | null;
  /** Display name for user-uploaded custom audio file. */
  customName?: string | null;
}

export const DEFAULT_JOURNEY_AUDIO: JourneyAudioConfig = {
  themeId: "none",
  volume: 0.45,
};

/**
 * Curated open-source (CC BY 4.0) background music themes commonly heard in
 * product walkthroughs, tutorials, and step-by-step video guidelines.
 * Bundled locally under public/audio/themes/ for offline playback & export.
 */
export const AUDIO_THEME_PRESETS: AudioThemePreset[] = [
  {
    id: "inspired",
    label: "Corporate Guide",
    mood: "Uplifting · Product walkthrough",
    trackTitle: "Inspired",
    artist: "Kevin MacLeod",
    license: "CC BY 4.0",
    src: "/audio/themes/inspired.mp3",
  },
  {
    id: "carefree",
    label: "Upbeat Tutorial",
    mood: "Bright · Cheerful how-to",
    trackTitle: "Carefree",
    artist: "Kevin MacLeod",
    license: "CC BY 4.0",
    src: "/audio/themes/carefree.mp3",
  },
  {
    id: "wallpaper",
    label: "Modern App Demo",
    mood: "Clean · Friendly tech",
    trackTitle: "Wallpaper",
    artist: "Kevin MacLeod",
    license: "CC BY 4.0",
    src: "/audio/themes/wallpaper.mp3",
  },
  {
    id: "lobby-time",
    label: "Chill Lounge",
    mood: "Relaxed · Smooth background",
    trackTitle: "Lobby Time",
    artist: "Kevin MacLeod",
    license: "CC BY 4.0",
    src: "/audio/themes/lobby-time.mp3",
  },
  {
    id: "tech-live",
    label: "Tech Energetic",
    mood: "Bouncy · Fast-paced demo",
    trackTitle: "Tech Live",
    artist: "Kevin MacLeod",
    license: "CC BY 4.0",
    src: "/audio/themes/tech-live.mp3",
  },
];

export function resolveAudioSource(config?: JourneyAudioConfig): string | null {
  if (!config || config.themeId === "none") return null;
  if (config.themeId === "custom") {
    return config.customUrl || null;
  }
  const preset = AUDIO_THEME_PRESETS.find((p) => p.id === config.themeId);
  return preset?.src ?? null;
}

export function getAudioThemePreset(
  themeId: AudioThemeId,
): AudioThemePreset | null {
  return AUDIO_THEME_PRESETS.find((p) => p.id === themeId) ?? null;
}

export interface PreparedVideoAudio {
  stream: MediaStream;
  start: () => void;
  stop: () => void;
}

/**
 * Decodes the selected audio theme via Web Audio API and prepares a looping
 * MediaStream audio track with smooth fade-in and fade-out for MediaRecorder.
 */
export async function prepareVideoAudioTrack(
  config: JourneyAudioConfig | undefined,
  totalDurationSec: number,
): Promise<PreparedVideoAudio | null> {
  const src = resolveAudioSource(config);
  if (!src) return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Web Audio API is not supported in this WebView.");
  }

  const response = await fetch(src);
  if (!response.ok) {
    throw new Error(`Failed to load audio theme (${response.status}).`);
  }
  const arrayBuffer = await response.arrayBuffer();

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer);
  } catch {
    await ctx.close().catch(() => {});
    throw new Error("Could not decode the selected audio file.");
  }

  const source = ctx.createBufferSource();
  source.buffer = decoded;
  source.loop = true;

  const gain = ctx.createGain();
  const destination = ctx.createMediaStreamDestination();
  source.connect(gain);
  gain.connect(destination);

  const targetVolume = Math.max(0.02, Math.min(1, config?.volume ?? 0.45));
  let started = false;
  let stopped = false;

  const start = () => {
    if (started || stopped) return;
    started = true;
    void ctx.resume();
    const now = ctx.currentTime;
    const fadeIn = Math.min(0.5, totalDurationSec * 0.15);
    const fadeOut = Math.min(1.2, totalDurationSec * 0.25);
    const fadeOutStart = Math.max(now + fadeIn, now + totalDurationSec - fadeOut);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(targetVolume, now + fadeIn);
    gain.gain.setValueAtTime(targetVolume, fadeOutStart);
    gain.gain.exponentialRampToValueAtTime(0.001, now + totalDurationSec);

    source.start(now);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      if (started) source.stop();
    } catch {
      // Ignore if already stopped
    }
    try {
      source.disconnect();
      gain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    destination.stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => {});
  };

  return {
    stream: destination.stream,
    start,
    stop,
  };
}
