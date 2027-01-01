import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Info, Loader2, MapPin, Send } from "lucide-react";
import { api } from "../../lib/tauri";
import type { GpsLocation } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import {
  CITY_PRESETS,
  DARK_TILE_URL,
  LIGHT_TILE_URL,
  TILE_ATTRIBUTION,
  createEmeraldMarkerIcon,
  isValidCoord,
  type SearchResult,
} from "./constants";
import { LocationSearch } from "./LocationSearch";

export interface MockGpsCardProps {
  activeSerial: string | null;
}

export function MockGpsCard({ activeSerial }: MockGpsCardProps) {
  const addToast = useUiStore((s) => s.addToast);
  const theme = useUiStore((s) => s.theme);

  const [lat, setLat] = useState("10.776900");
  const [lng, setLng] = useState("106.700900");
  const [altitude, setAltitude] = useState("10");
  const [method, setMethod] = useState<GpsLocation["method"]>("auto");
  const [gpsBusy, setGpsBusy] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const lastMarkerCoordRef = useRef<{ lat: number; lng: number }>({
    lat: 10.7769,
    lng: 106.7009,
  });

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

      <LocationSearch onSelectLocation={handleSelectSearchResult} />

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
          <code className="font-mono">geo fix</code> natively. Physical devices
          require a mock-location helper app selected under{" "}
          <em>Developer options → Select mock location app</em> to receive
          broadcast intents.
        </p>
      </div>
    </section>
  );
}
