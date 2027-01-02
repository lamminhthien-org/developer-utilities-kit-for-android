import { useEffect, useRef, useState } from "react";
import { Music, Square, Upload, Volume2, VolumeX } from "lucide-react";
import {
  AUDIO_THEME_PRESETS,
  getAudioThemePreset,
  resolveAudioSource,
  type AudioThemeId,
  type JourneyAudioConfig,
} from "./journeyAudio";

interface JourneyAudioPickerProps {
  audio: JourneyAudioConfig;
  /** When slideshow auto-play is active, stop preview to avoid double playback. */
  slideshowPlaying: boolean;
  onChange: (next: JourneyAudioConfig) => void;
}

export function JourneyAudioPicker({
  audio,
  slideshowPlaying,
  onChange,
}: JourneyAudioPickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const audioSrc = resolveAudioSource(audio);
  const preset = getAudioThemePreset(audio.themeId);

  const stopPreview = () => {
    const el = previewAudioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setPreviewing(false);
  };

  // Stop preview when slideshow auto-play starts or theme changes or unmount
  useEffect(() => {
    if (slideshowPlaying) {
      stopPreview();
    }
  }, [slideshowPlaying]);

  useEffect(() => {
    stopPreview();
  }, [audio.themeId, audio.customUrl]);

  useEffect(() => {
    const el = previewAudioRef.current;
    if (el) {
      el.volume = audio.volume;
    }
  }, [audio.volume]);

  useEffect(() => {
    return () => {
      const el = previewAudioRef.current;
      if (el) {
        el.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const handleTogglePreview = () => {
    if (!audioSrc) return;
    if (previewing) {
      stopPreview();
      return;
    }
    let el = previewAudioRef.current;
    if (!el) {
      el = new Audio();
      el.loop = true;
      previewAudioRef.current = el;
    }
    el.src = audioSrc;
    el.volume = audio.volume;
    el.currentTime = 0;
    void el
      .play()
      .then(() => setPreviewing(true))
      .catch(() => setPreviewing(false));
  };

  const handleSelectChange = (value: string) => {
    if (value === "__upload__") {
      fileInputRef.current?.click();
      return;
    }
    onChange({
      ...audio,
      themeId: value as AudioThemeId,
    });
  };

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (audio.customUrl) {
      URL.revokeObjectURL(audio.customUrl);
    }
    const url = URL.createObjectURL(file);
    onChange({
      ...audio,
      themeId: "custom",
      customUrl: url,
      customName: file.name,
    });
  };

  const tooltip = preset
    ? `${preset.trackTitle} — ${preset.artist} (${preset.license}) · ${preset.mood}`
    : audio.themeId === "custom" && audio.customName
      ? `Custom audio: ${audio.customName}`
      : "Background music theme for Auto-Play and Video Export";

  return (
    <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
      <Music
        className={`h-3.5 w-3.5 shrink-0 ${
          audioSrc ? "text-violet-500" : "text-zinc-400"
        }`}
      />
      <select
        value={audio.themeId}
        onChange={(e) => handleSelectChange(e.target.value)}
        className="max-w-[140px] truncate bg-transparent font-medium text-zinc-800 outline-none dark:text-zinc-200"
        title={tooltip}
      >
        <option value="none">No Audio</option>
        <optgroup label="Open-Source Themes (CC BY 4.0)">
          {AUDIO_THEME_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} ({p.trackTitle})
            </option>
          ))}
        </optgroup>
        {audio.customUrl && audio.customName && (
          <option value="custom">Custom: {audio.customName}</option>
        )}
        <option value="__upload__">+ Custom audio file…</option>
      </select>

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          handleFilePicked(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {audioSrc && (
        <>
          <button
            type="button"
            onClick={handleTogglePreview}
            disabled={slideshowPlaying}
            className={`inline-flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-40 ${
              previewing
                ? "bg-violet-500/20 text-violet-600 dark:text-violet-300"
                : "text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            }`}
            title={
              previewing
                ? "Stop audio preview"
                : `Preview audio theme (${tooltip})`
            }
          >
            {previewing ? (
              <Square className="h-2.5 w-2.5 fill-current" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>

          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={audio.volume}
            onChange={(e) =>
              onChange({ ...audio, volume: Number(e.target.value) })
            }
            className="h-1 w-14 cursor-pointer accent-violet-500"
            title={`Audio volume: ${Math.round(audio.volume * 100)}%`}
          />
        </>
      )}

      {!audioSrc && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          title="Upload custom MP3 / WAV / OGG audio"
        >
          <Upload className="h-3 w-3" />
        </button>
      )}

      {audioSrc && audio.volume <= 0.05 && (
        <VolumeX className="h-3 w-3 text-zinc-400" />
      )}
    </div>
  );
}
