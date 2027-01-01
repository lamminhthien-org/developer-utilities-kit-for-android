import { CaptureFilterBar } from "../components/network-capture/CaptureFilterBar";
import { CaptureHeader } from "../components/network-capture/CaptureHeader";
import { CaptureTrafficPane } from "../components/network-capture/CaptureTrafficPane";
import { ProxyControlsPanel } from "../components/network-capture/ProxyControlsPanel";
import { TargetAppBar } from "../components/network-capture/TargetAppBar";
import { useNetworkCapture } from "../components/network-capture/useNetworkCapture";
import { useTargetAppActions } from "../components/network-capture/useTargetAppActions";
import { useDevicesStore } from "../store/devices";
import { useUiStore } from "../store/ui";

export function NetworkCapturePage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const devices = useDevicesStore((s) => s.devices);
  const targetPackage = useUiStore((s) => s.targetPackage);
  const setTargetPackage = useUiStore((s) => s.setTargetPackage);

  const activeDevice = devices.find((d) => d.serial === activeSerial) ?? null;
  const isEmulator =
    activeDevice?.transport === "emulator" || Boolean(activeSerial?.startsWith("emulator-"));

  const appActions = useTargetAppActions(activeSerial, targetPackage);
  const capture = useNetworkCapture(activeSerial, isEmulator);

  return (
    <div className="flex h-full flex-col gap-4 p-5">
      <CaptureHeader
        isCapturing={capture.isCapturing}
        activeEngine={capture.activeEngine}
        activePort={capture.activePort}
        engine={capture.engine}
        extTools={capture.extTools}
        portInput={capture.portInput}
        busy={capture.busy}
        onSelectEngine={capture.handleSelectEngine}
        onPortInputChange={capture.setPortInput}
        onToggleServer={() => void capture.handleToggleServer()}
      />

      <TargetAppBar
        apps={appActions.apps}
        activeSerial={activeSerial}
        targetPackage={targetPackage}
        includeSystem={appActions.includeSystem}
        loadingApps={appActions.loadingApps}
        appActionBusy={appActions.appActionBusy}
        onTargetPackageChange={setTargetPackage}
        onIncludeSystemChange={appActions.setIncludeSystem}
        onRefreshApps={() => void appActions.loadApps()}
        onLaunchTargetApp={() => void appActions.handleLaunchTargetApp()}
        onForceStopTargetApp={() => void appActions.handleForceStopTargetApp()}
      />

      <ProxyControlsPanel
        activeSerial={activeSerial}
        status={capture.status}
        extTools={capture.extTools}
        activePort={capture.activePort}
        deviceProxy={capture.deviceProxy}
        deviceProxyBusy={capture.deviceProxyBusy}
        certBusy={capture.certBusy}
        isCapturing={capture.isCapturing}
        recommendedTarget={capture.recommendedTarget}
        showGuide={capture.showGuide}
        copiedSnippet={capture.copiedSnippet}
        onApplyDeviceProxy={(target, reverseFirst) =>
          void capture.handleApplyDeviceProxy(target, reverseFirst)
        }
        onClearDeviceProxy={() => void capture.handleClearDeviceProxy()}
        onToggleGuide={() => capture.setShowGuide((v) => !v)}
        onUseExternalPreset={(port) => void capture.handleUseExternalPreset(port)}
        onPushCaCert={(defaultPath) => void capture.handlePushCaCert(defaultPath)}
        onCopySnippet={() => void capture.handleCopySnippet()}
      />

      <CaptureFilterBar
        search={capture.search}
        protocolFilter={capture.protocolFilter}
        quickFilter={capture.quickFilter}
        stats={capture.stats}
        filteredCount={capture.filteredEntries.length}
        totalEntriesCount={capture.entries.length}
        onSearchChange={capture.setSearch}
        onProtocolFilterChange={capture.setProtocolFilter}
        onQuickFilterChange={capture.setQuickFilter}
        onExportJson={capture.handleExportJson}
        onClearEntries={() => void capture.handleClearEntries()}
      />

      <CaptureTrafficPane
        filteredEntries={capture.filteredEntries}
        selectedId={capture.selectedId}
        selectedEntry={capture.selectedEntry}
        detailTab={capture.detailTab}
        isCapturing={capture.isCapturing}
        onSelectEntry={(entry) => {
          capture.setSelectedId(entry.id);
          capture.setDetailTab("overview");
        }}
        onDetailTabChange={capture.setDetailTab}
      />
    </div>
  );
}
