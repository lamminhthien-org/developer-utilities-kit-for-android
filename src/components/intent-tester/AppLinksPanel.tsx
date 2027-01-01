import { Globe, Loader2, RefreshCw } from "lucide-react";
import { AppSelector } from "../AppSelector";
import type { AppLinkInfo, AppPackage } from "../../lib/types";
import { statusBadgeClass } from "./utils";

interface AppLinksPanelProps {
  activeSerial: string | null;
  apps: AppPackage[];
  loadingApps: boolean;
  appLinkPkg: string;
  onAppLinkPkgChange: (value: string) => void;
  appLinkInfo: AppLinkInfo | null;
  loadingLinks: boolean;
  verifyingLinks: boolean;
  showRawLinks: boolean;
  onToggleRawLinks: () => void;
  onInspect: () => void;
  onVerify: () => void;
}

export function AppLinksPanel({
  activeSerial,
  apps,
  loadingApps,
  appLinkPkg,
  onAppLinkPkgChange,
  appLinkInfo,
  loadingLinks,
  verifyingLinks,
  showRawLinks,
  onToggleRawLinks,
  onInspect,
  onVerify,
}: AppLinksPanelProps) {
  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Package Name
          </label>
          <AppSelector
            apps={apps}
            value={appLinkPkg || null}
            onChange={(val) => onAppLinkPkgChange(val ?? "")}
            disabled={!activeSerial || loadingApps}
            allLabel="Select an installed app…"
          />
          <input
            type="text"
            value={appLinkPkg}
            onChange={(e) => onAppLinkPkgChange(e.target.value)}
            placeholder="Or type package name (e.g. com.example.app)"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <button
          type="button"
          onClick={onInspect}
          disabled={!activeSerial || loadingLinks || !appLinkPkg.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-45"
        >
          {loadingLinks ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Globe className="h-3.5 w-3.5" />
          )}
          Inspect
        </button>
        <button
          type="button"
          onClick={onVerify}
          disabled={!activeSerial || verifyingLinks || !appLinkPkg.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {verifyingLinks ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Re-verify
        </button>
      </div>

      {appLinkInfo && (
        <div className="space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              {appLinkInfo.packageName}
            </div>
            {appLinkInfo.verificationState && (
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${statusBadgeClass(
                  appLinkInfo.verificationState,
                )}`}
              >
                {appLinkInfo.verificationState}
              </span>
            )}
          </div>

          {appLinkInfo.domains.length === 0 ? (
            <div className="rounded-lg bg-zinc-50 p-3 text-xs text-zinc-500 dark:bg-zinc-950/60 dark:text-zinc-400">
              No domain entries parsed. Check the raw output below.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {appLinkInfo.domains.map((d) => (
                <div
                  key={d.domain}
                  className="flex items-center justify-between px-3 py-2 text-xs"
                >
                  <span className="font-mono text-zinc-800 dark:text-zinc-200">
                    {d.domain}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadgeClass(
                      d.status,
                    )}`}
                  >
                    {d.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={onToggleRawLinks}
              className="text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              {showRawLinks ? "Hide raw output" : "Show raw output"}
            </button>
            {showRawLinks && (
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
                {appLinkInfo.raw || "(empty)"}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
