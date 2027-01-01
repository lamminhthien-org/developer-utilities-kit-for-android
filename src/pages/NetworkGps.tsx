import { useCallback, useEffect, useState } from "react";
import { NetworkThrottleCard } from "../components/NetworkThrottleCard";
import { MockGpsCard } from "../components/network-gps/MockGpsCard";
import {
  HttpProxyCard,
  NetworkTogglesCard,
} from "../components/network-gps/NetworkControls";
import { TimezoneCard } from "../components/network-gps/TimezoneCard";
import { api } from "../lib/tauri";
import type { NetworkState } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

export function NetworkGpsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  // Network state
  const [net, setNet] = useState<NetworkState | null>(null);
  const [netLoading, setNetLoading] = useState(false);
  const [proxyInput, setProxyInput] = useState("");
  const [netBusy, setNetBusy] = useState(false);

  // Timezone state
  const [currentTz, setCurrentTz] = useState<string | null>(null);
  const [tzLoading, setTzLoading] = useState(false);
  const [tzBusy, setTzBusy] = useState(false);
  const [tzInput, setTzInput] = useState("Asia/Ho_Chi_Minh");

  const loadNetwork = useCallback(async () => {
    if (!activeSerial) {
      setNet(null);
      return;
    }
    setNetLoading(true);
    try {
      const state = await api.getNetworkState(activeSerial);
      setNet(state);
      setProxyInput(state.httpProxy ?? "");
    } catch {
      // silent if offline
    } finally {
      setNetLoading(false);
    }
  }, [activeSerial]);

  const loadTimezone = useCallback(async () => {
    if (!activeSerial) {
      setCurrentTz(null);
      return;
    }
    setTzLoading(true);
    try {
      const tz = await api.getTimezone(activeSerial);
      setCurrentTz(tz);
      if (tz && tz.trim().length > 0) {
        setTzInput(tz.trim());
      }
    } catch {
      // silent if offline
    } finally {
      setTzLoading(false);
    }
  }, [activeSerial]);

  useEffect(() => {
    void loadNetwork();
    void loadTimezone();
  }, [loadNetwork, loadTimezone]);

  const toggleNet = async (
    label: string,
    fn: () => Promise<{ success: boolean; message: string; stderr: string }>,
  ) => {
    if (!activeSerial) return;
    setNetBusy(true);
    try {
      const res = await fn();
      if (res.success) {
        addToast({ kind: "success", title: `${label} updated` });
        await loadNetwork();
      } else {
        addToast({
          kind: "error",
          title: `${label} failed`,
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: `${label} failed`,
        message: formatError(err),
      });
    } finally {
      setNetBusy(false);
    }
  };

  const handleApplyProxy = async (proxy: string | null) => {
    if (!activeSerial) return;
    setNetBusy(true);
    try {
      const res = await api.setHttpProxy(activeSerial, proxy);
      if (res.success) {
        addToast({
          kind: "success",
          title: proxy ? `Proxy set to ${proxy}` : "Proxy cleared",
        });
        await loadNetwork();
      } else {
        addToast({
          kind: "error",
          title: "Proxy update failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Proxy update failed",
        message: formatError(err),
      });
    } finally {
      setNetBusy(false);
    }
  };

  const handleApplyTimezone = async (
    timezoneValue?: string,
  ): Promise<boolean> => {
    if (!activeSerial) return false;
    const tz = (timezoneValue ?? tzInput).trim();
    if (!tz) {
      addToast({
        kind: "warning",
        title: "Timezone required",
        message: "Select or enter an IANA timezone such as Asia/Ho_Chi_Minh.",
      });
      return false;
    }
    setTzBusy(true);
    try {
      const res = await api.setTimezone(activeSerial, tz);
      if (res.success) {
        addToast({
          kind: "success",
          title: `Timezone set to ${tz}`,
        });
        setTzInput(tz);
        await loadTimezone();
        return true;
      }
      addToast({
        kind: "error",
        title: "Timezone update failed",
        message: res.message || res.stderr,
      });
      return false;
    } catch (err) {
      addToast({
        kind: "error",
        title: "Timezone update failed",
        message: formatError(err),
      });
      return false;
    } finally {
      setTzBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Network, Throttle, GPS &amp; Timezone
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          {activeSerial
            ? `Throttle bandwidth/latency, simulate disconnect & reconnect, manage proxy, timezone, and mock location on ${activeSerial}`
            : "Select an active device to manage network throttle, GPS & timezone."}
        </p>
      </div>

      <NetworkThrottleCard onNetworkChanged={() => void loadNetwork()} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <NetworkTogglesCard
            activeSerial={activeSerial}
            net={net}
            netLoading={netLoading}
            netBusy={netBusy}
            onRefresh={() => void loadNetwork()}
            onToggleNet={(label, fn) => void toggleNet(label, fn)}
          />
          <HttpProxyCard
            activeSerial={activeSerial}
            httpProxy={net?.httpProxy}
            proxyInput={proxyInput}
            netBusy={netBusy}
            onProxyInputChange={setProxyInput}
            onApplyProxy={(proxy) => void handleApplyProxy(proxy)}
          />
          <TimezoneCard
            activeSerial={activeSerial}
            currentTz={currentTz}
            tzLoading={tzLoading}
            tzBusy={tzBusy}
            tzInput={tzInput}
            onTzInputChange={setTzInput}
            onRefresh={() => void loadTimezone()}
            onApplyTimezone={handleApplyTimezone}
          />
        </div>

        <MockGpsCard activeSerial={activeSerial} />
      </div>
    </div>
  );
}
