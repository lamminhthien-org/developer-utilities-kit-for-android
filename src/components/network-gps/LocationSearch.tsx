import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";
import {
  filterFallbackCities,
  isValidCoord,
  type NominatimItem,
  type SearchResult,
} from "./constants";

export interface LocationSearchProps {
  onSelectLocation: (item: SearchResult) => void;
}

export function LocationSearch({ onSelectLocation }: LocationSearchProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFallbackMode, setSearchFallbackMode] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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

  const handleSelectSearchResult = (item: SearchResult) => {
    onSelectLocation(item);
    setSearchQuery(item.name);
    setSearchOpen(false);
  };

  return (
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
  );
}
