import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Check,
  ChevronDown,
  Clock,
  Globe,
  Info,
  Loader2,
  MapPin,
  Plane,
  RefreshCw,
  Search,
  Send,
  Shield,
  Signal,
  Wifi,
  X,
} from "lucide-react";
import { NetworkThrottleCard } from "../components/NetworkThrottleCard";
import { api } from "../lib/tauri";
import type { GpsLocation, NetworkState } from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

interface CityPreset {
  name: string;
  label: string;
  lat: number;
  lng: number;
}

interface SearchResult {
  id: string;
  name: string;
  detail?: string;
  lat: number;
  lng: number;
  isFallback?: boolean;
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  name?: string;
}

const CITY_PRESETS: CityPreset[] = [
  { name: "Ho Chi Minh City", label: "Ho Chi Minh City, Vietnam", lat: 10.7769, lng: 106.7009 },
  { name: "Hanoi", label: "Hanoi, Vietnam", lat: 21.0285, lng: 105.8542 },
  { name: "Tokyo", label: "Tokyo, Japan", lat: 35.6762, lng: 139.6503 },
  { name: "Singapore", label: "Singapore", lat: 1.3521, lng: 103.8198 },
  { name: "San Francisco", label: "San Francisco, CA, USA", lat: 37.7749, lng: -122.4194 },
  { name: "London", label: "London, United Kingdom", lat: 51.5072, lng: -0.1276 },
];

const COMMON_TIMEZONES = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Hong_Kong",
  "Asia/Jakarta",
  "Asia/Manila",
  "Asia/Kolkata",
  "Asia/Dubai",
  "UTC",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Europe/Zurich",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Australia/Sydney",
  "Pacific/Auckland",
];

const DARK_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const LIGHT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function createEmeraldMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: "duk-gps-marker",
    html: `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(16,185,129,0.28);border:1px solid rgba(16,185,129,0.5);"></span>
        <span style="position:relative;width:12px;height:12px;border-radius:9999px;background:#10b981;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></span>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function filterFallbackCities(query: string): SearchResult[] {
  const q = query.trim().toLowerCase();
  return CITY_PRESETS.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.label.toLowerCase().includes(q),
  ).map((c) => ({
    id: `preset-${c.name}`,
    name: c.name,
    detail: c.label,
    lat: c.lat,
    lng: c.lng,
    isFallback: true,
  }));
}

export function NetworkGpsPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);
  const theme = useUiStore((s) => s.theme);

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
  const [tzDropdownOpen, setTzDropdownOpen] = useState(false);
  const tzContainerRef = useRef<HTMLDivElement | null>(null);

  // GPS state
  const [lat, setLat] = useState("10.776900");
  const [lng, setLng] = useState("106.700900");
  const [altitude, setAltitude] = useState("10");
  const [method, setMethod] = useState<GpsLocation["method"]>("auto");
  const [gpsBusy, setGpsBusy] = useState(false);

  // Location search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFallbackMode, setSearchFallbackMode] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const lastMarkerCoordRef = useRef<{ lat: number; lng: number }>({
    lat: 10.7769,
    lng: 106.7009,
  });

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

  // Close dropdowns on outside click or Escape
  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setSearchOpen(false);
      }
      if (tzContainerRef.current && !tzContainerRef.current.contains(target)) {
        setTzDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setTzDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initialLat = lastMarkerCoordRef.current.lat;
    const initialLng = lastMarkerCoordRef.current.lng;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: 12,
      zoomControl: true,
    });

    const initialTileUrl = theme === "dark" ? DARK_TILE_URL : LIGHT_TILE_URL;
    const tileLayer = L.tileLayer(initialTileUrl, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon: createEmeraldMarkerIcon(),
    }).addTo(map);

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      lastMarkerCoordRef.current = { lat: pos.lat, lng: pos.lng };
      setLat(pos.lat.toFixed(6));
      setLng(pos.lng.toFixed(6));
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      const { lat: nextLat, lng: nextLng } = e.latlng;
      marker.setLatLng([nextLat, nextLng]);
      lastMarkerCoordRef.current = { lat: nextLat, lng: nextLng };
      setLat(nextLat.toFixed(6));
      setLng(nextLng.toFixed(6));
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
    };
    // Intentionally initialize once; theme tile swapping handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch tile layer when theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const nextUrl = theme === "dark" ? DARK_TILE_URL : LIGHT_TILE_URL;
    if (tileLayerRef.current) {
      tileLayerRef.current.setUrl(nextUrl);
    } else {
      tileLayerRef.current = L.tileLayer(nextUrl, {
        attribution: TILE_ATTRIBUTION,
        maxZoom: 19,
      }).addTo(map);
    }
  }, [theme]);

  // Smoothly pan map when lat/lng inputs change externally
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const nextLat = Number(lat);
    const nextLng = Number(lng);
    if (!isValidCoord(nextLat, nextLng)) return;

    const prev = lastMarkerCoordRef.current;
    if (
      Math.abs(prev.lat - nextLat) < 1e-6 &&
      Math.abs(prev.lng - nextLng) < 1e-6
    ) {
      return;
    }

    lastMarkerCoordRef.current = { lat: nextLat, lng: nextLng };
    marker.setLatLng([nextLat, nextLng]);
    map.panTo([nextLat, nextLng], { animate: true, duration: 0.45 });
  }, [lat, lng]);

  // Debounced Nominatim autocomplete search with offline city fallback
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(filterFallbackCities(""));
      setSearchLoading(false);
      setSearchFallbackMode(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(
          trimmed,
        )}`;
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            Accept: "application/json",
          },
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = (await response.json()) as NominatimItem[];
        const mapped: SearchResult[] = data
          .map((item) => {
            const parsedLat = Number(item.lat);
            const parsedLng = Number(item.lon);
            const parts = item.display_name.split(",");
            const title = (item.name || parts[0] || item.display_name).trim();
            const detail =
              parts.length > 1 ? parts.slice(1).join(",").trim() : undefined;
            return {
              id: `osm-${item.place_id}`,
              name: title,
              detail,
              lat: parsedLat,
              lng: parsedLng,
            };
          })
          .filter((r) => isValidCoord(r.lat, r.lng));

        if (mapped.length > 0) {
          setSearchResults(mapped);
          setSearchFallbackMode(false);
        } else {
          setSearchResults(filterFallbackCities(trimmed));
          setSearchFallbackMode(true);
        }
      } catch (err) {
        if ((err as DOMException)?.name === "AbortError") {
          return;
        }
        setSearchResults(filterFallbackCities(trimmed));
        setSearchFallbackMode(true);
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const flyToLocation = useCallback((nextLat: number, nextLng: number, zoom = 13) => {
    lastMarkerCoordRef.current = { lat: nextLat, lng: nextLng };
    setLat(nextLat.toFixed(6));
    setLng(nextLng.toFixed(6));
    const map = mapRef.current;
    const marker = markerRef.current;
    if (marker) {
      marker.setLatLng([nextLat, nextLng]);
    }
    if (map) {
      map.flyTo([nextLat, nextLng], zoom, { duration: 0.7 });
    }
  }, []);

  const handleSelectSearchResult = (item: SearchResult) => {
    flyToLocation(item.lat, item.lng, item.isFallback ? 12 : 14);
    setSearchQuery(item.name);
    setSearchOpen(false);
  };

  const filteredTimezones = useMemo(() => {
    const q = tzInput.trim().toLowerCase();
    if (!q) return COMMON_TIMEZONES;
    return COMMON_TIMEZONES.filter((tz) => tz.toLowerCase().includes(q));
  }, [tzInput]);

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

  const handleApplyTimezone = async (timezoneValue?: string) => {
    if (!activeSerial) return;
    const tz = (timezoneValue ?? tzInput).trim();
    if (!tz) {
      addToast({
        kind: "warning",
        title: "Timezone required",
        message: "Select or enter an IANA timezone such as Asia/Ho_Chi_Minh.",
      });
      return;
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
        setTzDropdownOpen(false);
        await loadTimezone();
      } else {
        addToast({
          kind: "error",
          title: "Timezone update failed",
          message: res.message || res.stderr,
        });
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Timezone update failed",
        message: formatError(err),
      });
    } finally {
      setTzBusy(false);
    }
  };

  const handleSendGps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSerial) return;
    const latNum = Number(lat);
    const lngNum = Number(lng);
    const altNum = altitude.trim() === "" ? null : Number(altitude);
    if (!isValidCoord(latNum, lngNum)) {
      addToast({
        kind: "warning",
        title: "Invalid coordinates",
        message:
          "Latitude must be between -90 and 90, and longitude between -180 and 180.",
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
          message: res.message || `${latNum.toFixed(6)}, ${lngNum.toFixed(6)}`,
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
        {/* Left column: Network Toggles, HTTP Proxy, Timezone */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Network Toggles
              </h3>
              <button
                type="button"
                onClick={() => void loadNetwork()}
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
                    void toggleNet("Wi-Fi", () =>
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
                    void toggleNet("Mobile Data", () =>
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
                    void toggleNet("Airplane Mode", () =>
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
                className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-600 disabled:opacity-50"
              >
                Apply
              </button>
              <button
                type="button"
                disabled={!activeSerial || netBusy}
                onClick={() => void handleApplyProxy(null)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Clear
              </button>
            </div>
          </section>

          {/* Timezone Control Card */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Clock className="h-4 w-4 text-emerald-500" />
                Device Timezone
              </h3>
              <button
                type="button"
                onClick={() => void loadTimezone()}
                disabled={!activeSerial || tzLoading}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RefreshCw
                  className={`h-3 w-3 ${tzLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
              <Globe className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Current:
              </span>
              <code className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {tzLoading
                  ? "Loading..."
                  : currentTz || (activeSerial ? "Unknown" : "No device")}
              </code>
            </div>

            <div className="mt-3 space-y-2.5">
              <div ref={tzContainerRef} className="relative">
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Select or enter IANA timezone
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={tzInput}
                    onFocus={() => setTzDropdownOpen(true)}
                    onChange={(e) => {
                      setTzInput(e.target.value);
                      setTzDropdownOpen(true);
                    }}
                    placeholder="e.g. Asia/Ho_Chi_Minh"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-3 pr-8 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    aria-label="Toggle timezone list"
                    onClick={() => setTzDropdownOpen((open) => !open)}
                    className="absolute right-2 rounded p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        tzDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {tzDropdownOpen && (
                  <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-52 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                    {filteredTimezones.length > 0 ? (
                      filteredTimezones.map((tz) => {
                        const selected = tz === tzInput.trim();
                        return (
                          <button
                            key={tz}
                            type="button"
                            onClick={() => {
                              setTzInput(tz);
                              setTzDropdownOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                              selected
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            }`}
                          >
                            <span>{tz}</span>
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </button>
                        );
                      })
                    ) : (
                      <div className="px-2.5 py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        No preset match — click Apply Timezone to use{" "}
                        <code className="font-mono text-zinc-800 dark:text-zinc-200">
                          {tzInput.trim()}
                        </code>
                        .
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!activeSerial || tzBusy || !tzInput.trim()}
                onClick={() => void handleApplyTimezone()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
              >
                {tzBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                Apply Timezone
              </button>
            </div>
          </section>
        </div>

        {/* Right column: Interactive Mock GPS */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <MapPin className="h-4 w-4 text-emerald-500" />
              Mock GPS Location
            </h3>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Click map or drag pin to set coordinates
            </span>
          </div>

          {/* Location Search Dropdown */}
          <div ref={searchContainerRef} className="relative z-30 mt-3">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search city, address, or landmark (OpenStreetMap)..."
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-14 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <div className="absolute right-2.5 flex items-center gap-1">
                {searchLoading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                )}
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults(filterFallbackCities(""));
                      setSearchFallbackMode(false);
                    }}
                    className="rounded p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {searchOpen && (
              <div className="absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
                {searchFallbackMode && searchQuery.trim().length > 0 && (
                  <div className="px-2.5 py-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                    Offline or no remote matches — showing built-in cities
                  </div>
                )}
                {searchResults.length > 0 ? (
                  searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSearchResult(item)}
                      className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {item.name}
                        </div>
                        {item.detail && (
                          <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                            {item.detail}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                        {item.lat.toFixed(3)}, {item.lng.toFixed(3)}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No matching locations found.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Leaflet Map */}
          <div className="relative z-0 mt-3 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <div ref={mapContainerRef} className="h-[280px] w-full" />
          </div>

          {/* Quick City Preset Chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {CITY_PRESETS.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => flyToLocation(c.lat, c.lng, 12)}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-emerald-500/50 hover:text-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:text-emerald-400"
              >
                {c.name}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendGps} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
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
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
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
                  type="number"
                  step="any"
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-600 disabled:opacity-50"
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
