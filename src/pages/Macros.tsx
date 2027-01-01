import { ScreenMacroCanvas } from "../components/ScreenMacroCanvas";
import { MacroHeader } from "../components/macros/MacroHeader";
import { MacroInspectorModal } from "../components/macros/MacroInspectorModal";
import { MacroPlaybackBar } from "../components/macros/MacroPlaybackBar";
import { MacroStepBuilder } from "../components/macros/MacroStepBuilder";
import { MacroStepList } from "../components/macros/MacroStepList";
import { SpamBurstPanel } from "../components/macros/SpamBurstPanel";
import { useMacroBuilder } from "../components/macros/useMacroBuilder";

export function MacrosPage() {
  const m = useMacroBuilder();

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <MacroHeader
        activeSerial={m.activeSerial}
        isRecording={m.isRecording}
        onImport={() => void m.handleImportJson()}
        onExport={() => void m.handleExportJson()}
        onOpenInspector={m.setInspectorTab}
        onToggleRecord={() => void m.handleToggleRecord()}
      />

      <MacroPlaybackBar
        name={m.script.name}
        loops={m.loops}
        speed={m.speed}
        estDurationMs={m.estDurationMs}
        isPlaying={m.isPlaying}
        canPlay={Boolean(m.activeSerial) && m.script.actions.length > 0}
        playbackEvent={m.playbackEvent}
        progressPct={m.progressPct}
        onNameChange={m.setName}
        onLoopsChange={m.setLoops}
        onSpeedChange={m.setSpeed}
        onPlay={() => void m.handlePlay()}
        onStop={() => void m.handleStop()}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
        <div className="space-y-4">
          <ScreenMacroCanvas
            activeSerial={m.activeSerial}
            preview={m.preview}
            isCapturing={m.isCapturing}
            onCapture={() => void m.capturePreview(false)}
            autoRefresh={m.autoRefresh}
            onToggleAutoRefresh={() => m.setAutoRefresh((v) => !v)}
            toolMode={m.toolMode}
            onChangeToolMode={m.setToolMode}
            fallbackWidth={m.script.screenWidth ?? 1080}
            fallbackHeight={m.script.screenHeight ?? 2400}
            actions={m.script.actions}
            hoveredIndex={m.hoveredIndex}
            playingStepIndex={m.playingStepIndex}
            selectedPoint={m.selectedPoint}
            onSelectPoint={m.handleCanvasSelectPoint}
            onTapAt={m.handleCanvasTap}
            onSwipeDraw={m.handleCanvasSwipe}
          />

          <SpamBurstPanel
            targetX={m.selectedPoint?.x ?? m.x}
            targetY={m.selectedPoint?.y ?? m.y}
            spamCount={m.spamCount}
            spamWindowMs={m.spamWindowMs}
            computedSpamInterval={m.computedSpamInterval}
            onSpamCountChange={m.setSpamCount}
            onSpamWindowMsChange={m.setSpamWindowMs}
            onAddSpamBurst={m.handleAddSpamBurst}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <MacroStepBuilder
            newType={m.newType}
            x={m.x}
            y={m.y}
            x2={m.x2}
            y2={m.y2}
            durationMs={m.durationMs}
            delayMs={m.delayMs}
            pauseMs={m.pauseMs}
            textVal={m.textVal}
            keycode={m.keycode}
            onNewTypeChange={m.setNewType}
            onXChange={m.setX}
            onYChange={m.setY}
            onX2Change={m.setX2}
            onY2Change={m.setY2}
            onDurationMsChange={m.setDurationMs}
            onDelayMsChange={m.setDelayMs}
            onPauseMsChange={m.setPauseMs}
            onTextValChange={m.setTextVal}
            onKeycodeChange={m.setKeycode}
            onAddAction={m.handleAddAction}
          />

          <MacroStepList
            actions={m.script.actions}
            playingStepIndex={m.playingStepIndex}
            onHoverIndex={m.setHoveredIndex}
            onUpdateAction={m.updateAction}
            onMoveAction={m.moveAction}
            onDuplicateAction={m.duplicateAction}
            onRemoveAction={m.removeAction}
            onClearActions={m.clearActions}
          />
        </div>
      </div>

      {m.inspectorTab && (
        <MacroInspectorModal
          tab={m.inspectorTab}
          script={m.script}
          copied={m.copied}
          onTabChange={m.setInspectorTab}
          onCopy={() => void m.handleCopyInspector()}
          onClose={() => m.setInspectorTab(null)}
        />
      )}
    </div>
  );
}
