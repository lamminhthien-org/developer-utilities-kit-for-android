import { Plane, RefreshCw, Shield, Signal, Wifi } from "lucide-react";
import { api } from "../../lib/tauri";
import type { NetworkState } from "../../lib/types";

export interface NetworkTogglesCardProps {
  activeSerial: string | null;
  net: NetworkState | null;
  netLoading: boolean;
  netBusy: boolean;
  onRefresh: () => void;
  onToggleNet: (
    label: string,
    fn: () => Promise<{ success: boolean; message: string; stderr: string }>,
  ) => void;
}

export function NetworkTogglesCard({
  activeSerial,
  net,
  netLoading,
  netBusy,
  onRefresh,
  onToggleNet,
}: NetworkTogglesCardProps) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Network Toggles
        </h3>
        <button
          type="button"
          onClick={onRefresh}
          disabled={!activeSerial || netLoading}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RefreshCw
            className={`h-3 w-3 ${netLoading ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      <div className="mt-4 space-y-2.5">
        {[
          {
            label: "Wi-Fi",
            icon: Wifi,
            enabled: net?.wifiEnabled ?? false,
            onToggle: () =>
              onToggleNet("Wi-Fi", () =>
                api.setWifiEnabled(
                  activeSerial!,
                  !(net?.wifiEnabled ?? false),
                ),
              ),
          },
          {
            label: "Mobile Data",
            icon: Signal,
            enabled: net?.dataEnabled ?? false,
            onToggle: () =>
              onToggleNet("Mobile Data", () =>
                api.setDataEnabled(
                  activeSerial!,
                  !(net?.dataEnabled ?? false),
                ),
              ),
          },
          {
            label: "Airplane Mode",
            icon: Plane,
            enabled: net?.airplaneMode ?? false,
            onToggle: () =>
              onToggleNet("Airplane Mode", () =>
                api.setAirplaneMode(
                  activeSerial!,
                  !(net?.airplaneMode ?? false),
                ),
              ),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex items-center justify-between rounded-lg border border-zinc-100 bg-zinc-50 px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 ${
                    item.enabled ? "text-emerald-500" : "text-zinc-400"
                  }`}
                />
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {item.label}
                </span>
              </div>
              <button
                type="button"
                disabled={!activeSerial || netBusy}
                onClick={item.onToggle}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                  item.enabled
                    ? "bg-emerald-500 text-white hover:bg-emerald-600"
                    : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                }`}
              >
                {item.enabled ? "ON" : "OFF"}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export interface HttpProxyCardProps {
  activeSerial: string | null;
  httpProxy: string | null | undefined;
  proxyInput: string;
  netBusy: boolean;
  onProxyInputChange: (value: string) => void;
  onApplyProxy: (proxy: string | null) => void;
}

export function HttpProxyCard({
  activeSerial,
  httpProxy,
  proxyInput,
  netBusy,
  onProxyInputChange,
  onApplyProxy,
}: HttpProxyCardProps) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        <Shield className="h-4 w-4 text-emerald-500" />
        HTTP Proxy
      </h3>
      <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
        Current:{" "}
        <code className="font-mono text-zinc-800 dark:text-zinc-200">
          {httpProxy || "None"}
        </code>
      </p>

      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={proxyInput}
          onChange={(e) => onProxyInputChange(e.target.value)}
          placeholder="192.168.1.10:8888"
          className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <button
          type="button"
          disabled={!activeSerial || netBusy || !proxyInput.trim()}
          onClick={() => onApplyProxy(proxyInput.trim())}
          className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-600 disabled:opacity-50"
        >
          Apply
        </button>
        <button
          type="button"
          disabled={!activeSerial || netBusy}
          onClick={() => onApplyProxy(null)}
          className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Clear
        </button>
      </div>
    </section>
  );
}
