import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Clock, Globe, Loader2, RefreshCw } from "lucide-react";
import { COMMON_TIMEZONES } from "./constants";

export interface TimezoneCardProps {
  activeSerial: string | null;
  currentTz: string | null;
  tzLoading: boolean;
  tzBusy: boolean;
  tzInput: string;
  onTzInputChange: (value: string) => void;
  onRefresh: () => void;
  onApplyTimezone: (timezoneValue?: string) => Promise<boolean>;
}

export function TimezoneCard({
  activeSerial,
  currentTz,
  tzLoading,
  tzBusy,
  tzInput,
  onTzInputChange,
  onRefresh,
  onApplyTimezone,
}: TimezoneCardProps) {
  const [tzDropdownOpen, setTzDropdownOpen] = useState(false);
  const tzContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (tzContainerRef.current && !tzContainerRef.current.contains(target)) {
        setTzDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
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

  const filteredTimezones = useMemo(() => {
    const q = tzInput.trim().toLowerCase();
    if (!q) return COMMON_TIMEZONES;
    return COMMON_TIMEZONES.filter((tz) => tz.toLowerCase().includes(q));
  }, [tzInput]);

  const handleApply = async () => {
    const ok = await onApplyTimezone();
    if (ok) {
      setTzDropdownOpen(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Clock className="h-4 w-4 text-emerald-500" />
          Device Timezone
        </h3>
        <button
          type="button"
          onClick={onRefresh}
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
                onTzInputChange(e.target.value);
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
                        onTzInputChange(tz);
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
          onClick={() => void handleApply()}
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
  );
}
