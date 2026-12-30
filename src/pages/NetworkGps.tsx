import { useCallback, useEffect, useState } from "react";
import {
  Info,
  Loader2,
  MapPin,
  Plane,
  RefreshCw,
  Send,
  Shield,
  Signal,
  Wifi,
} from "lucide-react";
import { api } from "../lib/tauri";
import type { GpsLocation, NetworkState } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

const CITY_PRESETS = [
  { name: "Ho Chi Minh City", lat: 10.7769, lng: 106.7009 },
  { name: "Hanoi", lat: 21.0285, lng: 105.8542 },
  { name: "Tokyo", lat: 35.6762, lng: 139.6503 },
  { name: "San Francisco", lat: 37.7749, lng: -122.4194 },
  { name: "London", lat: 51.5072, lng: -0.1276 },
];

export function NetworkGpsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [net, setNet] = useState<NetworkState | null>(null);
  const [netLoading, setNetLoading] = useState(false);
  const [proxyInput, setProxyInput] = useState("");
  const [netBusy, setNetBusy] = useState(false);

  const [lat, setLat] = useState("10.7769");
  const [lng, setLng] = useState("106.7009");
  const [altitude, setAltitude] = useState("10");
  const [method, setMethod] = useState<GpsLocation["method"]>("auto");
  const [gpsBusy, setGpsBusy] = useState(false);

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

  useEffect(() => {
    void loadNetwork();
  }, [loadNetwork]);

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

  const handleSendGps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSerial) return;
    const latNum = Number(lat);
    const lngNum = Number(lng);
    const altNum = altitude.trim() === "" ? null : Number(altitude);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      addToast({
        kind: "warning",
        title: "Invalid coordinates",
        message: "Latitude and longitude must be valid numbers.",
      });
      return;
    }
    setGpsBusy(true);
    try {
      const res = await api.setMockGps(activeSerial, {
        lat: latNum,
        lng: lngNum,
        altitude: altNum !== null && !Number.isNaN(altNum) ? altNum : null,
        method,
      });
      if (res.success) {
        addToast({
          kind: "success",
          title: "Mock GPS sent",
          message: res.message || `${latNum.toFixed(4)}, ${lngNum.toFixed(4)}`,
        });
      } else {
        addToast({
          kind: "error",
          title: "Mock GPS failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Mock GPS failed",
        message: formatError(err),
      });
    } finally {
      setGpsBusy(false);
    }
  };

  // Map lat/lng onto simple equirectangular SVG (360 x 180)
  const parsedLat = Math.max(-90, Math.min(90, Number(lat) || 0));
  const parsedLng = Math.max(-180, Math.min(180, Number(lng) || 0));
  const pinX = ((parsedLng + 180) / 360) * 360;
  const pinY = ((90 - parsedLat) / 180) * 180;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Network &amp; Mock GPS
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          {activeSerial
            ? `Configure connectivity, proxy, and location on ${activeSerial}`
            : "Select an active device to manage network & GPS."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Network & Proxy column */}
        <div className="space-y-5">
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Network Toggles
              </h3>
              <button
                type="button"
                onClick={() => void loadNetwork()}
                disabled={!activeSerial || netLoading}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
                    void toggleNet("Wi-Fi", () =>
                      api.setWifiEnabled(activeSerial!, !(net?.wifiEnabled ?? false)),
                    ),
                },
                {
                  label: "Mobile Data",
                  icon: Signal,
                  enabled: net?.dataEnabled ?? false,
                  onToggle: () =>
                    void toggleNet("Mobile Data", () =>
                      api.setDataEnabled(activeSerial!, !(net?.dataEnabled ?? false)),
                    ),
                },
                {
                  label: "Airplane Mode",
                  icon: Plane,
                  enabled: net?.airplaneMode ?? false,
                  onToggle: () =>
                    void toggleNet("Airplane Mode", () =>
                      api.setAirplaneMode(activeSerial!, !(net?.airplaneMode ?? false)),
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

          {/* HTTP Proxy */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Shield className="h-4 w-4 text-emerald-500" />
              HTTP Proxy
            </h3>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              Current:{" "}
              <code className="font-mono text-zinc-800 dark:text-zinc-200">
                {net?.httpProxy || "None"}
              </code>
            </p>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={proxyInput}
                onChange={(e) => setProxyInput(e.target.value)}
                placeholder="192.168.1.10:8888"
                className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="button"
                disabled={!activeSerial || netBusy || !proxyInput.trim()}
                onClick={() => void handleApplyProxy(proxyInput.trim())}
                className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                Apply
              </button>
              <button
                type="button"
                disabled={!activeSerial || netBusy}
                onClick={() => void handleApplyProxy(null)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Clear
              </button>
            </div>
          </section>
        </div>

        {/* Mock GPS column */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <MapPin className="h-4 w-4 text-emerald-500" />
            Mock GPS Location
          </h3>

          {/* Interactive SVG Coordinate Grid */}
          <div className="mt-3 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
            <svg
              viewBox="0 0 360 180"
              className="h-40 w-full cursor-crosshair"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 360;
                const y = ((e.clientY - rect.top) / rect.height) * 180;
                const nextLng = x - 180;
                const nextLat = 90 - y;
                setLat(nextLat.toFixed(4));
                setLng(nextLng.toFixed(4));
              }}
            >
              {/* Grid lines */}
              {Array.from({ length: 11 }).map((_, i) => (
                <line
                  key={`v-${i}`}
                  x1={(i + 1) * 30}
                  y1={0}
                  x2={(i + 1) * 30}
                  y2={180}
                  stroke="rgba(113,113,122,0.25)"
                  strokeWidth={0.6}
                />
              ))}
              {Array.from({ length: 5 }).map((_, i) => (
                <line
                  key={`h-${i}`}
                  x1={0}
                  y1={(i + 1) * 30}
                  x2={360}
                  y2={(i + 1) * 30}
                  stroke="rgba(113,113,122,0.25)"
                  strokeWidth={0.6}
                />
              ))}
              {/* Equator & Prime Meridian */}
              <line
                x1={0}
                y1={90}
                x2={360}
                y2={90}
                stroke="rgba(16,185,129,0.35)"
                strokeDasharray="3 3"
                strokeWidth={0.8}
              />
              <line
                x1={180}
                y1={0}
                x2={180}
                y2={180}
                stroke="rgba(16,185,129,0.35)"
                strokeDasharray="3 3"
                strokeWidth={0.8}
              />
              {/* City preset dots */}
              {CITY_PRESETS.map((c) => {
                const cx = ((c.lng + 180) / 360) * 360;
                const cy = ((90 - c.lat) / 180) * 180;
                return (
                  <circle
                    key={c.name}
                    cx={cx}
                    cy={cy}
                    r={2.2}
                    fill="rgba(161,161,170,0.7)"
                  />
                );
              })}
              {/* Selected pin */}
              <circle
                cx={pinX}
                cy={pinY}
                r={9}
                fill="rgba(16,185,129,0.2)"
              />
              <circle
                cx={pinX}
                cy={pinY}
                r={3.5}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth={1.2}
              />
            </svg>
          </div>

          {/* City presets */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {CITY_PRESETS.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => {
                  setLat(c.lat.toFixed(4));
                  setLng(c.lng.toFixed(4));
                }}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-emerald-500/50 hover:text-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {c.name}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendGps} className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Latitude
                </label>
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Longitude
                </label>
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Altitude (m)
                </label>
                <input
                  type="text"
                  value={altitude}
                  onChange={(e) => setAltitude(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Method
                </label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as GpsLocation["method"])
                  }
                  className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                >
                  <option value="auto">Auto</option>
                  <option value="emu">Emulator (geo fix)</option>
                  <option value="broadcast">Broadcast Intent</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={!activeSerial || gpsBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
              >
                {gpsBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Send Location
              </button>
            </div>
          </form>

          {/* Technical note */}
          <div className="mt-4 flex gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              <strong>Note:</strong> Android emulators accept{" "}
              <code className="font-mono">geo fix</code> natively. Physical
              devices require a mock-location helper app selected under{" "}
              <em>Developer options → Select mock location app</em> to receive
              broadcast intents.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
