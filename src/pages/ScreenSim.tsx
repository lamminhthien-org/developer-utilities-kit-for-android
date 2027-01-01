import { PreviewControlPanel } from "../components/screen-sim/PreviewControlPanel";
import { ScreenSimHeader } from "../components/screen-sim/ScreenSimHeader";
import { TemplateLibrary } from "../components/screen-sim/TemplateLibrary";
import { useScreenSim } from "../components/screen-sim/useScreenSim";

export function ScreenSimPage() {
  const sim = useScreenSim();

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-6">
      <ScreenSimHeader
        onlineDevices={sim.onlineDevices}
        activeSerial={sim.activeSerial}
        setActiveSerial={sim.setActiveSerial}
        simState={sim.simState}
        loadingState={sim.loadingState}
        applying={sim.applying}
        hasOverride={sim.hasOverride}
        onRefresh={() => void sim.loadDeviceState()}
        onReset={() => void sim.handleResetDevice()}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <TemplateLibrary
          brandTabs={sim.brandTabs}
          brandFilter={sim.brandFilter}
          setBrandFilter={sim.setBrandFilter}
          search={sim.search}
          setSearch={sim.setSearch}
          filteredTemplates={sim.filteredTemplates}
          selectedId={sim.selectedId}
          activeSerial={sim.activeSerial}
          applying={sim.applying}
          applyingTemplateId={sim.applyingTemplateId}
          onSelectTemplate={sim.selectTemplate}
          onApplyTemplate={(tpl) => {
            sim.selectTemplate(tpl);
            void sim.applyConfigToDevice(
              {
                width: tpl.width,
                height: tpl.height,
                density: tpl.density,
                cutoutOverlay: tpl.cutoutOverlay,
                label: tpl.name,
              },
              tpl.id,
            );
          }}
          onDeleteCustomTemplate={sim.handleDeleteCustomTemplate}
        />

        <PreviewControlPanel
          selectedTemplate={sim.selectedTemplate}
          draftWidth={sim.draftWidth}
          setDraftWidth={sim.setDraftWidth}
          draftHeight={sim.draftHeight}
          setDraftHeight={sim.setDraftHeight}
          draftDensity={sim.draftDensity}
          setDraftDensity={sim.setDraftDensity}
          draftCutout={sim.draftCutout}
          setDraftCutout={sim.setDraftCutout}
          draftNotchType={sim.draftNotchType}
          setDraftNotchType={sim.setDraftNotchType}
          draftCornerRadius={sim.draftCornerRadius}
          draftViewport={sim.draftViewport}
          previewDims={sim.previewDims}
          applyRes={sim.applyRes}
          setApplyRes={sim.setApplyRes}
          applyDpi={sim.applyDpi}
          setApplyDpi={sim.setApplyDpi}
          applyCutout={sim.applyCutout}
          setApplyCutout={sim.setApplyCutout}
          simState={sim.simState}
          availableOverlaySet={sim.availableOverlaySet}
          activeSerial={sim.activeSerial}
          applying={sim.applying}
          savingCustom={sim.savingCustom}
          setSavingCustom={sim.setSavingCustom}
          customName={sim.customName}
          setCustomName={sim.setCustomName}
          lastResult={sim.lastResult}
          adbCommandPreview={sim.adbCommandPreview}
          onApply={() =>
            void sim.applyConfigToDevice({
              width: sim.draftWidth,
              height: sim.draftHeight,
              density: sim.draftDensity,
              cutoutOverlay: sim.draftCutout,
              label: sim.selectedTemplate.name,
            })
          }
          onSaveCustomTemplate={sim.handleSaveCustomTemplate}
        />
      </div>
    </div>
  );
}
