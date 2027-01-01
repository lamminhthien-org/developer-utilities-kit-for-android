import { Loader2, Moon, Sliders, Sun, SunMoon } from "lucide-react";
import type { DevOptionsState } from "../../lib/types";
import { ANIM_PRESETS } from "./constants";

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="min-w-0">
        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
          {label}
        </p>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[18px]" : "translate-x-[3px]"
          }`}
        />
      </button>
    </div>
  );
}

export interface DevOptionsCardProps {
  devOpts: DevOptionsState | null;
  fontScaleDraft: number;
  disabled: boolean;
  busyKey: string | null;
  onFontScaleDraftChange: (scale: number) => void;
  onAnimationScale: (scale: number) => void;
  onDarkMode: (mode: "no" | "yes" | "auto") => void;
  onApplyFontScale: () => void;
  onDevToggle: (
    key: "show_touches" | "pointer_location" | "stay_awake",
    label: string,
    enabled: boolean,
  ) => void;
}

export function DevOptionsCard({
  devOpts,
  fontScaleDraft,
  disabled,
  busyKey,
  onFontScaleDraftChange,
  onAnimationScale,
  onDarkMode,
  onApplyFontScale,
  onDevToggle,
}: DevOptionsCardProps) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 xl:col-span-2 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center gap-2">
        <Sliders className="h-4 w-4 text-emerald-500" />
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Quick Developer Options
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left column: Animation scales, Dark mode, Font scale */}
        <div className="space-y-4">
          {/* Animation scales */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Animation Scales
              </span>
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {devOpts?.windowAnimationScale !== null &&
                devOpts?.windowAnimationScale !== undefined
                  ? `win ${devOpts.windowAnimationScale}x · trans ${
                      devOpts.transitionAnimationScale ?? "—"
                    }x · anim ${devOpts.animatorDurationScale ?? "—"}x`
                  : "—"}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ANIM_PRESETS.map((preset) => {
                const active =
                  devOpts?.windowAnimationScale === preset.value &&
                  devOpts?.transitionAnimationScale === preset.value &&
                  devOpts?.animatorDurationScale === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    disabled={disabled || busyKey !== null}
                    onClick={() => onAnimationScale(preset.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                      active
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dark mode */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Dark Mode
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {(
                [
                  { mode: "no", label: "Light", Icon: Sun },
                  { mode: "yes", label: "Dark", Icon: Moon },
                  { mode: "auto", label: "Auto", Icon: SunMoon },
                ] as const
              ).map(({ mode, label, Icon }) => {
                const active = devOpts?.darkMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={disabled || busyKey !== null}
                    onClick={() => onDarkMode(mode)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                      active
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font scale */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Font Scale
              </span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {fontScaleDraft.toFixed(2)}x
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-zinc-400">0.85x</span>
              <input
                type="range"
                min={0.85}
                max={1.5}
                step={0.05}
                value={fontScaleDraft}
                disabled={disabled}
                onChange={(e) => onFontScaleDraftChange(Number(e.target.value))}
                className="flex-1 accent-emerald-500"
              />
              <span className="font-mono text-[11px] text-zinc-400">1.5x</span>
              <button
                type="button"
                disabled={disabled || busyKey !== null}
                onClick={onApplyFontScale}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busyKey === "font-scale" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Apply
              </button>
            </div>
          </div>
        </div>

        {/* Right column: Toggle switches */}
        <div className="flex flex-col justify-center gap-2.5">
          <ToggleRow
            label="Show Touches"
            description="Display visual feedback for screen taps."
            checked={devOpts?.showTouches ?? false}
            disabled={disabled || busyKey !== null}
            onToggle={(next) =>
              onDevToggle("show_touches", "Show Touches", next)
            }
          />
          <ToggleRow
            label="Pointer Location"
            description="Show current touch coordinates overlay."
            checked={devOpts?.pointerLocation ?? false}
            disabled={disabled || busyKey !== null}
            onToggle={(next) =>
              onDevToggle("pointer_location", "Pointer Location", next)
            }
          />
          <ToggleRow
            label="Stay Awake (plugged)"
            description="Keep the screen on while charging."
            checked={devOpts?.stayAwake ?? false}
            disabled={disabled || busyKey !== null}
            onToggle={(next) =>
              onDevToggle("stay_awake", "Stay Awake (plugged)", next)
            }
          />
        </div>
      </div>
    </section>
  );
}
