import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import type { AppPackage } from "../lib/types";

interface AppSelectorProps {
  apps: AppPackage[];
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  allLabel?: string;
  placeholder?: string;
  className?: string;
}

export function AppSelector({
  apps,
  value,
  onChange,
  disabled = false,
  allLabel = "All Apps",
  placeholder = "Search packages…",
  className = "",
}: AppSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const selectedApp = useMemo(
    () => (value ? apps.find((a) => a.packageName === value) ?? null : null),
    [apps, value]
  );

  const trimmedQuery = query.trim().toLowerCase();

  const filteredApps = useMemo(() => {
    if (!trimmedQuery) return apps;
    return apps.filter((a) =>
      a.packageName.toLowerCase().includes(trimmedQuery)
    );
  }, [apps, trimmedQuery]);

  // Flat list of selectable items for keyboard navigation (null represents "all")
  const selectableItems = useMemo(() => {
    const showAll = !trimmedQuery || allLabel.toLowerCase().includes(trimmedQuery);
    const items: Array<string | null> = [];
    if (showAll) items.push(null);
    for (const app of filteredApps) {
      items.push(app.packageName);
    }
    return items;
  }, [filteredApps, trimmedQuery, allLabel]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setHighlightIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (highlightIdx >= selectableItems.length) {
      setHighlightIdx(Math.max(0, selectableItems.length - 1));
    }
  }, [selectableItems.length, highlightIdx]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLButtonElement>(
      `[data-idx="${highlightIdx}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightIdx, open]);

  const selectItem = (pkg: string | null) => {
    onChange(pkg);
    setOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) =>
        selectableItems.length === 0 ? 0 : (i + 1) % selectableItems.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) =>
        selectableItems.length === 0
          ? 0
          : (i - 1 + selectableItems.length) % selectableItems.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectableItems.length > 0 && highlightIdx < selectableItems.length) {
        selectItem(selectableItems[highlightIdx]);
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-left font-mono text-xs text-zinc-800 outline-none transition-colors hover:border-zinc-300 focus:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600"
        title={value ?? allLabel}
      >
        <span className="truncate">
          {value ? (
            <>
              {value}
              {selectedApp?.isSystem ? (
                <span className="ml-1 text-[10px] text-zinc-400">[sys]</span>
              ) : null}
            </>
          ) : (
            <span className="font-sans text-zinc-600 dark:text-zinc-300">
              {allLabel}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear selected app"
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-full min-w-[300px] max-w-[440px] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
          {/* Search input */}
          <div className="flex items-center gap-2 border-b border-zinc-200 px-2.5 py-2 dark:border-zinc-800">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightIdx(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder={placeholder}
              className="w-full bg-transparent font-mono text-xs text-zinc-800 outline-none placeholder:font-sans placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setHighlightIdx(0);
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Scrollable bounded list */}
          <div ref={listRef} className="max-h-60 overflow-y-auto p-1">
            {selectableItems.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-zinc-400 dark:text-zinc-500">
                No matching apps
              </div>
            ) : (
              selectableItems.map((pkg, idx) => {
                const isSelected = value === pkg;
                const isHighlighted = idx === highlightIdx;
                const app = pkg
                  ? filteredApps.find((a) => a.packageName === pkg)
                  : null;
                return (
                  <button
                    key={pkg ?? "__all__"}
                    data-idx={idx}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => selectItem(pkg)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isHighlighted
                        ? "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                        : "text-zinc-700 dark:text-zinc-200"
                    } ${isSelected ? "font-semibold" : ""}`}
                  >
                    <span
                      className={`truncate ${pkg ? "font-mono" : "font-sans"}`}
                      title={pkg ?? allLabel}
                    >
                      {pkg ? (
                        <>
                          {pkg}
                          {app?.isSystem ? (
                            <span className="ml-1.5 rounded bg-zinc-100 px-1 py-0.5 font-sans text-[10px] font-normal text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                              sys
                            </span>
                          ) : null}
                        </>
                      ) : (
                        allLabel
                      )}
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Count footer */}
          <div className="border-t border-zinc-200 bg-zinc-50/70 px-2.5 py-1 text-[10px] text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-500">
            {trimmedQuery
              ? `${filteredApps.length} / ${apps.length} apps`
              : `${apps.length} apps`}
          </div>
        </div>
      )}
    </div>
  );
}
