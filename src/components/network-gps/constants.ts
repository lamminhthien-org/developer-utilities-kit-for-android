import L from "leaflet";

export interface CityPreset {
  name: string;
  label: string;
  lat: number;
  lng: number;
}

export interface SearchResult {
  id: string;
  name: string;
  detail?: string;
  lat: number;
  lng: number;
  isFallback?: boolean;
}

export interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  name?: string;
}

export const CITY_PRESETS: CityPreset[] = [
  { name: "Ho Chi Minh City", label: "Ho Chi Minh City, Vietnam", lat: 10.7769, lng: 106.7009 },
  { name: "Hanoi", label: "Hanoi, Vietnam", lat: 21.0285, lng: 105.8542 },
  { name: "Tokyo", label: "Tokyo, Japan", lat: 35.6762, lng: 139.6503 },
  { name: "Singapore", label: "Singapore", lat: 1.3521, lng: 103.8198 },
  { name: "San Francisco", label: "San Francisco, CA, USA", lat: 37.7749, lng: -122.4194 },
  { name: "London", label: "London, United Kingdom", lat: 51.5072, lng: -0.1276 },
];

export const COMMON_TIMEZONES = [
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

export const DARK_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const LIGHT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function createEmeraldMarkerIcon(): L.DivIcon {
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

export function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function filterFallbackCities(query: string): SearchResult[] {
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
