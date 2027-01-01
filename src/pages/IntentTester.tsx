import { Link2, Radio, ShieldCheck } from "lucide-react";
import { AppLinksPanel } from "../components/intent-tester/AppLinksPanel";
import { CommandResultPanel } from "../components/intent-tester/CommandResultPanel";
import { DeepLinkForm } from "../components/intent-tester/DeepLinkForm";
import { HistoryPresetsPanel } from "../components/intent-tester/HistoryPresetsPanel";
import { IntentBuilderForm } from "../components/intent-tester/IntentBuilderForm";
import { TopActivityBanner } from "../components/intent-tester/TopActivityBanner";
import { useIntentTester } from "../components/intent-tester/useIntentTester";

export function IntentTesterPage() {
  const s = useIntentTester();

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Link2 className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Deep Link &amp; Intent Tester
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Test URIs, launch activities, send broadcasts, and inspect App Links verification.
            </p>
          </div>
        </div>

        <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => s.setTab("deeplink")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              s.tab === "deeplink"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Deep Link
          </button>
          <button
            type="button"
            onClick={() => s.setTab("builder")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              s.tab === "builder"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Activity &amp; Broadcast
          </button>
          <button
            type="button"
            onClick={() => s.setTab("applinks")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              s.tab === "applinks"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            App Links
          </button>
        </div>
      </div>

      <TopActivityBanner
        activeSerial={s.activeSerial}
        topActivity={s.topActivity}
        loadingTop={s.loadingTop}
        onUse={s.useTopActivity}
        onCopy={(text) => void s.handleCopy("top activity", text)}
        onRefresh={() => void s.refreshTopActivity()}
      />

      {/* Main Content Grid */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          {s.tab === "deeplink" && (
            <DeepLinkForm
              activeSerial={s.activeSerial}
              apps={s.apps}
              loadingApps={s.loadingApps}
              uri={s.uri}
              onUriChange={s.setUri}
              targetPackage={s.targetPackage}
              onTargetPackageChange={s.setTargetPackage}
              action={s.action}
              onActionChange={s.setAction}
              wait={s.wait}
              onWaitChange={s.setWait}
              presetName={s.presetName}
              onPresetNameChange={s.setPresetName}
              onSavePreset={s.handleSavePreset}
              running={s.running}
              onLaunch={() => void s.executeIntent(s.currentRequest)}
            />
          )}

          {s.tab === "builder" && (
            <IntentBuilderForm
              activeSerial={s.activeSerial}
              apps={s.apps}
              loadingApps={s.loadingApps}
              builderMode={s.builderMode}
              onBuilderModeChange={s.setBuilderMode}
              wait={s.wait}
              onWaitChange={s.setWait}
              action={s.action}
              onActionChange={s.setAction}
              component={s.component}
              onComponentChange={s.setComponent}
              uri={s.uri}
              onUriChange={s.setUri}
              targetPackage={s.targetPackage}
              onTargetPackageChange={s.setTargetPackage}
              flags={s.flags}
              onFlagsChange={s.setFlags}
              categories={s.categories}
              categoryDraft={s.categoryDraft}
              onCategoryDraftChange={s.setCategoryDraft}
              onAddCategory={s.addCategory}
              onRemoveCategory={s.removeCategory}
              extras={s.extras}
              onAddExtra={s.addExtra}
              onUpdateExtra={s.updateExtra}
              onRemoveExtra={s.removeExtra}
              presetName={s.presetName}
              onPresetNameChange={s.setPresetName}
              onSavePreset={s.handleSavePreset}
              running={s.running}
              onExecute={() => void s.executeIntent(s.currentRequest)}
            />
          )}

          {s.tab === "applinks" && (
            <AppLinksPanel
              activeSerial={s.activeSerial}
              apps={s.apps}
              loadingApps={s.loadingApps}
              appLinkPkg={s.appLinkPkg}
              onAppLinkPkgChange={s.setAppLinkPkg}
              appLinkInfo={s.appLinkInfo}
              loadingLinks={s.loadingLinks}
              verifyingLinks={s.verifyingLinks}
              showRawLinks={s.showRawLinks}
              onToggleRawLinks={() => s.setShowRawLinks((v) => !v)}
              onInspect={() => void s.handleInspectAppLinks()}
              onVerify={() => void s.handleVerifyAppLinks()}
            />
          )}

          {s.tab !== "applinks" && (
            <CommandResultPanel
              previewCommand={s.previewCommand}
              lastResult={s.lastResult}
              onCopyCommand={(cmd) => void s.handleCopy("command", cmd)}
            />
          )}
        </div>

        <HistoryPresetsPanel
          historyTab={s.historyTab}
          onHistoryTabChange={s.setHistoryTab}
          history={s.history}
          presets={s.presets}
          activeSerial={s.activeSerial}
          running={s.running}
          onClearHistory={() => s.setHistory([])}
          onLoadRequest={s.loadRequestIntoForm}
          onRunRequest={(req) => {
            s.loadRequestIntoForm(req);
            void s.executeIntent(req);
          }}
          onDeleteItem={s.deleteSavedItem}
        />
      </div>
    </div>
  );
}
