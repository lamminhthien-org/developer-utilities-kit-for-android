import { RefreshCw, Zap } from "lucide-react";
import { BatterySimulatorCard } from "../components/power-dev/BatterySimulatorCard";
import { DevOptionsCard } from "../components/power-dev/DevOptionsCard";
import { DozeStandbyCard } from "../components/power-dev/DozeStandbyCard";
import { usePowerDevState } from "../components/power-dev/usePowerDevState";

export function PowerDevPage() {
  const {
    activeSerial,
    loading,
    busyKey,
    battery,
    simLevel,
    setSimLevel,
    simCharging,
    setSimCharging,
    simTempC,
    setSimTempC,
    doze,
    apps,
    selectedPkg,
    setSelectedPkg,
    standbyBucket,
    targetBucket,
    setTargetBucket,
    devOpts,
    fontScaleDraft,
    setFontScaleDraft,
    loadAll,
    handleApplyBattery,
    handleResetBattery,
    handleDozeAction,
    handleWhitelist,
    handleSetBucket,
    handleAnimationScale,
    handleDarkMode,
    handleApplyFontScale,
    handleDevToggle,
  } = usePowerDevState();

  const disabled = !activeSerial || loading;

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Zap className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Power, Doze &amp; Dev Options
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Simulate battery state, control Doze &amp; App Standby buckets, and toggle quick Developer Options.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={!activeSerial || loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {!activeSerial ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/50 p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
          <Zap className="mb-2 h-7 w-7 text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No device selected
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Connect or select an Android device to simulate battery, Doze mode, and Developer Options.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <BatterySimulatorCard
            battery={battery}
            simLevel={simLevel}
            simCharging={simCharging}
            simTempC={simTempC}
            disabled={disabled}
            busyKey={busyKey}
            onSimLevelChange={setSimLevel}
            onSimChargingChange={setSimCharging}
            onSimTempCChange={setSimTempC}
            onApply={() => void handleApplyBattery()}
            onReset={() => void handleResetBattery()}
          />

          <DozeStandbyCard
            doze={doze}
            apps={apps}
            selectedPkg={selectedPkg}
            standbyBucket={standbyBucket}
            targetBucket={targetBucket}
            disabled={disabled}
            busyKey={busyKey}
            onSelectedPkgChange={setSelectedPkg}
            onTargetBucketChange={setTargetBucket}
            onDozeAction={(action, label) => void handleDozeAction(action, label)}
            onWhitelist={(add) => void handleWhitelist(add)}
            onSetBucket={(bucket) => void handleSetBucket(bucket)}
          />

          <DevOptionsCard
            devOpts={devOpts}
            fontScaleDraft={fontScaleDraft}
            disabled={disabled}
            busyKey={busyKey}
            onFontScaleDraftChange={setFontScaleDraft}
            onAnimationScale={(scale) => void handleAnimationScale(scale)}
            onDarkMode={(mode) => void handleDarkMode(mode)}
            onApplyFontScale={() => void handleApplyFontScale()}
            onDevToggle={(key, label, enabled) =>
              void handleDevToggle(key, label, enabled)
            }
          />
        </div>
      )}
    </div>
  );
}
