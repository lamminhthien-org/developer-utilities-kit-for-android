import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bookmark,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  History,
  Link2,
  Loader2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { AppSelector } from "../components/AppSelector";
import { api } from "../lib/tauri";
import type {
  AppLinkInfo,
  AppPackage,
  IntentExecResult,
  IntentExtra,
  IntentRequest,
  TopActivityInfo,
} from "../lib/types";
import { useDevicesStore } from "../store/devices";
import { formatError, useUiStore } from "../store/ui";

type TesterTab = "deeplink" | "builder" | "applinks";
type ExtraKind = "string" | "bool" | "int" | "long" | "float";

interface SavedIntentItem {
  id: string;
  label: string;
  request: IntentRequest;
  timestamp: string;
  command?: string;
  success?: boolean;
}

const HISTORY_STORAGE_KEY = "adb-toolkit-intent-history-v1";
const PRESETS_STORAGE_KEY = "adb-toolkit-intent-presets-v1";
const MAX_HISTORY = 40;

const COMMON_ACTIONS = [
  "android.intent.action.VIEW",
  "android.intent.action.MAIN",
  "android.intent.action.SEND",
  "android.intent.action.DIAL",
  "android.settings.APPLICATION_DETAILS_SETTINGS",
];

function shellQuote(value: string): string {
  if (
    value.length > 0 &&
    /^[A-Za-z0-9_\-./:=+]+$/.test(value)
  ) {
    return value;
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function buildPreviewCommand(req: IntentRequest, serial: string | null): string {
  const prefix = serial ? `adb -s ${shellQuote(serial)} shell` : "adb shell";
  const parts: string[] = [];
  const mode = req.mode;

  if (mode === "deeplink") {
    parts.push("am", "start");
    if (req.wait) parts.push("-W");
    const action = req.action?.trim() || "android.intent.action.VIEW";
    parts.push("-a", shellQuote(action));
    parts.push("-d", req.uri?.trim() ? shellQuote(req.uri.trim()) : "'<uri>'");
  } else if (mode === "activity") {
    parts.push("am", "start");
    if (req.wait) parts.push("-W");
    if (req.action?.trim()) parts.push("-a", shellQuote(req.action.trim()));
    if (req.uri?.trim()) parts.push("-d", shellQuote(req.uri.trim()));
  } else {
    parts.push("am", "broadcast");
    if (req.action?.trim()) parts.push("-a", shellQuote(req.action.trim()));
    if (req.uri?.trim()) parts.push("-d", shellQuote(req.uri.trim()));
  }

  if (req.component?.trim()) parts.push("-n", shellQuote(req.component.trim()));
  if (req.package?.trim()) parts.push("-p", shellQuote(req.package.trim()));

  for (const cat of req.categories) {
    if (cat.trim()) parts.push("-c", shellQuote(cat.trim()));
  }

  for (const extra of req.extras) {
    const key = extra.key.trim();
    if (!key) continue;
    const flagMap: Record<string, string> = {
      string: "--es",
      bool: "--ez",
      int: "--ei",
      long: "--el",
      float: "--ef",
    };
    const flag = flagMap[extra.kind] ?? "--es";
    parts.push(flag, shellQuote(key), shellQuote(extra.value));
  }

  if (req.flags?.trim()) {
    const tokens = req.flags.trim().split(/\s+/);
    if (tokens.length === 1 && !tokens[0].startsWith("-")) {
      parts.push("-f", shellQuote(tokens[0]));
    } else {
      for (const tok of tokens) parts.push(shellQuote(tok));
    }
  }

  return `${prefix} ${parts.join(" ")}`;
}

function loadSavedList(key: string): SavedIntentItem[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedList(key: string, items: SavedIntentItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function statusBadgeClass(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "verified" || s === "always" || s === "approved") {
    return "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-400";
  }
  if (s === "partial" || s === "1024" || /^\d+$/.test(s)) {
    return "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-400";
  }
  if (s === "none" || s === "unverified" || s === "denied") {
    return "bg-red-500/10 text-red-700 ring-1 ring-red-500/20 dark:text-red-400";
  }
  return "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function IntentTesterPage() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<TesterTab>("deeplink");
  const [apps, setApps] = useState<AppPackage[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  // Top resumed activity
  const [topActivity, setTopActivity] = useState<TopActivityInfo | null>(null);
  const [loadingTop, setLoadingTop] = useState(false);

  // Shared / Deep Link fields
  const [uri, setUri] = useState("https://example.com/");
  const [action, setAction] = useState("");
  const [builderMode, setBuilderMode] = useState<"activity" | "broadcast">("activity");
  const [component, setComponent] = useState("");
  const [targetPackage, setTargetPackage] = useState<string>("");
  const [categories, setCategories] = useState<string[]>([]);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [extras, setExtras] = useState<IntentExtra[]>([]);
  const [flags, setFlags] = useState("");
  const [wait, setWait] = useState(true);

  // Execution state
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<IntentExecResult | null>(null);

  // App Links Inspector
  const [appLinkPkg, setAppLinkPkg] = useState("");
  const [appLinkInfo, setAppLinkInfo] = useState<AppLinkInfo | null>(null);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [verifyingLinks, setVerifyingLinks] = useState(false);
  const [showRawLinks, setShowRawLinks] = useState(false);

  // History & Presets
  const [historyTab, setHistoryTab] = useState<"history" | "presets">("history");
  const [history, setHistory] = useState<SavedIntentItem[]>(() =>
    loadSavedList(HISTORY_STORAGE_KEY),
  );
  const [presets, setPresets] = useState<SavedIntentItem[]>(() =>
    loadSavedList(PRESETS_STORAGE_KEY),
  );
  const [presetName, setPresetName] = useState("");

  useEffect(() => {
    persistSavedList(HISTORY_STORAGE_KEY, history);
  }, [history]);

  useEffect(() => {
    persistSavedList(PRESETS_STORAGE_KEY, presets);
  }, [presets]);

  // Load installed apps for AppSelector
  useEffect(() => {
    if (!activeSerial) {
      setApps([]);
      return;
    }
    let cancelled = false;
    setLoadingApps(true);
    api
      .listApps(activeSerial, false)
      .then((list) => {
        if (!cancelled) setApps(list);
      })
      .catch(() => {
        if (!cancelled) setApps([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingApps(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSerial]);

  const refreshTopActivity = useCallback(async () => {
    if (!activeSerial) return;
    setLoadingTop(true);
    try {
      const info = await api.getTopActivity(activeSerial);
      setTopActivity(info);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to read top activity",
        message: formatError(err),
      });
    } finally {
      setLoadingTop(false);
    }
  }, [activeSerial, addToast]);

  useEffect(() => {
    if (activeSerial) {
      void refreshTopActivity();
    } else {
      setTopActivity(null);
    }
  }, [activeSerial, refreshTopActivity]);

  const currentRequest = useMemo<IntentRequest>(() => {
    const mode = tab === "deeplink" ? "deeplink" : builderMode;
    return {
      mode,
      uri: uri.trim() || null,
      action: action.trim() || null,
      component: tab === "deeplink" ? null : component.trim() || null,
      package: targetPackage.trim() || null,
      categories: tab === "deeplink" ? [] : categories,
      extras: tab === "deeplink" ? [] : extras.filter((e) => e.key.trim().length > 0),
      flags: tab === "deeplink" ? null : flags.trim() || null,
      wait: mode === "broadcast" ? false : wait,
    };
  }, [tab, builderMode, uri, action, component, targetPackage, categories, extras, flags, wait]);

  const previewCommand = useMemo(
    () => buildPreviewCommand(currentRequest, activeSerial),
    [currentRequest, activeSerial],
  );

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "success", title: `Copied ${label}` });
    } catch {
      addToast({ kind: "error", title: `Failed to copy ${label}` });
    }
  };

  const executeIntent = async (req: IntentRequest) => {
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device selected" });
      return;
    }
    setRunning(true);
    try {
      const res = await api.sendIntent(activeSerial, req);
      setLastResult(res);
      const label =
        req.mode === "deeplink"
          ? req.uri || "Deep link"
          : req.component || req.action || req.package || req.mode;

      const item: SavedIntentItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label,
        request: req,
        timestamp: new Date().toISOString(),
        command: res.builtCommand,
        success: res.success,
      };
      setHistory((prev) => [item, ...prev].slice(0, MAX_HISTORY));

      addToast({
        kind: res.success ? "success" : "error",
        title: res.success ? "Intent sent" : "Intent failed",
        message: res.message,
      });

      if (req.mode !== "broadcast" && res.success) {
        void refreshTopActivity();
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to send intent",
        message: formatError(err),
      });
    } finally {
      setRunning(false);
    }
  };

  const loadRequestIntoForm = (req: IntentRequest) => {
    setUri(req.uri ?? "");
    setAction(req.action ?? "");
    setComponent(req.component ?? "");
    setTargetPackage(req.package ?? "");
    setCategories(req.categories ?? []);
    setExtras(req.extras ?? []);
    setFlags(req.flags ?? "");
    setWait(req.wait);
    if (req.mode === "deeplink") {
      setTab("deeplink");
    } else {
      setBuilderMode(req.mode === "broadcast" ? "broadcast" : "activity");
      setTab("builder");
    }
  };

  const handleSavePreset = () => {
    const fallback =
      currentRequest.mode === "deeplink"
        ? currentRequest.uri || "Deep Link Preset"
        : currentRequest.component || currentRequest.action || "Intent Preset";
    const label = presetName.trim() || fallback;
    const item: SavedIntentItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      request: currentRequest,
      timestamp: new Date().toISOString(),
      command: buildPreviewCommand(currentRequest, null),
    };
    setPresets((prev) => [item, ...prev]);
    setPresetName("");
    setHistoryTab("presets");
    addToast({ kind: "success", title: "Preset saved", message: label });
  };

  const addCategory = () => {
    const c = categoryDraft.trim();
    if (!c || categories.includes(c)) {
      setCategoryDraft("");
      return;
    }
    setCategories((prev) => [...prev, c]);
    setCategoryDraft("");
  };

  const addExtra = () => {
    setExtras((prev) => [...prev, { key: "", kind: "string", value: "" }]);
  };

  const updateExtra = (idx: number, patch: Partial<IntentExtra>) => {
    setExtras((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeExtra = (idx: number) => {
    setExtras((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleInspectAppLinks = async (pkgOverride?: string) => {
    const pkg = (pkgOverride ?? appLinkPkg).trim();
    if (!activeSerial) {
      addToast({ kind: "warning", title: "No active device selected" });
      return;
    }
    if (!pkg) {
      addToast({ kind: "warning", title: "Enter a package name first" });
      return;
    }
    setLoadingLinks(true);
    try {
      const info = await api.getAppLinks(activeSerial, pkg);
      setAppLinkInfo(info);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to inspect app links",
        message: formatError(err),
      });
    } finally {
      setLoadingLinks(false);
    }
  };

  const handleVerifyAppLinks = async () => {
    const pkg = appLinkPkg.trim();
    if (!activeSerial || !pkg) return;
    setVerifyingLinks(true);
    try {
      const res = await api.verifyAppLinks(activeSerial, pkg);
      addToast({
        kind: res.success ? "success" : "error",
        title: res.success ? "Re-verification triggered" : "Re-verification failed",
        message: res.message,
      });
      if (res.success) {
        await handleInspectAppLinks(pkg);
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to re-verify app links",
        message: formatError(err),
      });
    } finally {
      setVerifyingLinks(false);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <Link2 className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Deep Link &amp; Intent Tester
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Test URIs, launch activities, send broadcasts, and inspect App Links verification.
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setTab("deeplink")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "deeplink"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Deep Link
          </button>
          <button
            type="button"
            onClick={() => setTab("builder")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "builder"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Activity &amp; Broadcast
          </button>
          <button
            type="button"
            onClick={() => setTab("applinks")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "applinks"
                ? "bg-emerald-500 text-white"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            App Links
          </button>
        </div>
      </div>

      {/* Top Resumed Activity live card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="flex min-w-0 items-center gap-2.5">
          <Activity className="h-4 w-4 shrink-0 text-emerald-500" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Top Resumed Activity
            </div>
            {topActivity?.activity ? (
              <div className="truncate font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {topActivity.activity}
              </div>
            ) : (
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                {activeSerial ? "No resumed activity detected" : "Connect a device to inspect"}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {topActivity?.activity && (
            <>
              <button
                type="button"
                onClick={() => {
                  setComponent(topActivity.activity ?? "");
                  if (topActivity.packageName) setTargetPackage(topActivity.packageName);
                  setBuilderMode("activity");
                  setTab("builder");
                }}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                Use
              </button>
              <button
                type="button"
                onClick={() => void handleCopy("top activity", topActivity.activity ?? "")}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void refreshTopActivity()}
            disabled={!activeSerial || loadingTop}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3 w-3 ${loadingTop ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Active Tester Form + Live Command Preview */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          {tab === "deeplink" && (
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Deep Link / URI
                </label>
                <input
                  type="text"
                  value={uri}
                  onChange={(e) => setUri(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !running) {
                      void executeIntent(currentRequest);
                    }
                  }}
                  placeholder="https://example.com/product/42 or myapp://home"
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Target Package (optional)
                  </label>
                  <div className="flex flex-col gap-1.5">
                    <AppSelector
                      apps={apps}
                      value={targetPackage || null}
                      onChange={(val) => setTargetPackage(val ?? "")}
                      disabled={!activeSerial || loadingApps}
                      allLabel="Any matching app"
                      placeholder="Filter installed apps…"
                    />
                    <input
                      type="text"
                      value={targetPackage}
                      onChange={(e) => setTargetPackage(e.target.value)}
                      placeholder="Or type package name (e.g. com.example.app)"
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-zinc-800 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Action (optional override)
                  </label>
                  <input
                    type="text"
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                    placeholder="android.intent.action.VIEW"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={wait}
                      onChange={(e) => setWait(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-zinc-300 accent-emerald-500"
                    />
                    Wait for launch completion (<code className="font-mono text-[11px]">-W</code>)
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name…"
                    className="w-40 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void executeIntent(currentRequest)}
                  disabled={!activeSerial || running || !uri.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-45"
                >
                  {running ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  Launch Deep Link
                </button>
              </div>
            </div>
          )}

          {tab === "builder" && (
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              {/* Activity vs Broadcast toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => setBuilderMode("activity")}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      builderMode === "activity"
                        ? "bg-emerald-500 text-white"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    Start Activity (am start)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderMode("broadcast")}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      builderMode === "broadcast"
                        ? "bg-emerald-500 text-white"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    Broadcast (am broadcast)
                  </button>
                </div>

                {builderMode === "activity" && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={wait}
                      onChange={(e) => setWait(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-emerald-500"
                    />
                    Wait (<code className="font-mono text-[11px]">-W</code>)
                  </label>
                )}
              </div>

              {/* Action */}
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Action (-a)
                </label>
                <input
                  type="text"
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  placeholder="android.intent.action.MAIN"
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {COMMON_ACTIONS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAction(a)}
                      className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:border-emerald-500/40 hover:text-emerald-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-emerald-400"
                    >
                      {a.split(".").pop()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Component (-n)
                  </label>
                  <input
                    type="text"
                    value={component}
                    onChange={(e) => setComponent(e.target.value)}
                    placeholder="com.example.app/.MainActivity"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Data URI (-d)
                  </label>
                  <input
                    type="text"
                    value={uri}
                    onChange={(e) => setUri(e.target.value)}
                    placeholder="Optional data URI"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Package (-p)
                  </label>
                  <AppSelector
                    apps={apps}
                    value={targetPackage || null}
                    onChange={(val) => setTargetPackage(val ?? "")}
                    disabled={!activeSerial || loadingApps}
                    allLabel="None"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Flags (-f or --activity-*)
                  </label>
                  <input
                    type="text"
                    value={flags}
                    onChange={(e) => setFlags(e.target.value)}
                    placeholder="0x10000000 or --activity-clear-top"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              {/* Categories */}
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Categories (-c)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={categoryDraft}
                    onChange={(e) => setCategoryDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCategory();
                      }
                    }}
                    placeholder="android.intent.category.DEFAULT"
                    className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={addCategory}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                {categories.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {categories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        {cat}
                        <button
                          type="button"
                          onClick={() =>
                            setCategories((prev) => prev.filter((c) => c !== cat))
                          }
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Typed Extras */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Extras
                  </label>
                  <button
                    type="button"
                    onClick={addExtra}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    <Plus className="h-3 w-3" />
                    Add Extra
                  </button>
                </div>
                {extras.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200 py-3 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
                    No extras added
                  </div>
                ) : (
                  <div className="space-y-2">
                    {extras.map((extra, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                        <select
                          value={extra.kind}
                          onChange={(e) =>
                            updateExtra(idx, { kind: e.target.value as ExtraKind })
                          }
                          className="w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                        >
                          <option value="string">String</option>
                          <option value="bool">Bool</option>
                          <option value="int">Int</option>
                          <option value="long">Long</option>
                          <option value="float">Float</option>
                        </select>
                        <input
                          type="text"
                          value={extra.key}
                          onChange={(e) => updateExtra(idx, { key: e.target.value })}
                          placeholder="key"
                          className="w-36 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                        <input
                          type="text"
                          value={extra.value}
                          onChange={(e) => updateExtra(idx, { value: e.target.value })}
                          placeholder={extra.kind === "bool" ? "true / false" : "value"}
                          className="min-w-[120px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={() => removeExtra(idx)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name…"
                    className="w-40 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void executeIntent(currentRequest)}
                  disabled={!activeSerial || running}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-500 disabled:opacity-45"
                >
                  {running ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {builderMode === "broadcast" ? "Send Broadcast" : "Start Activity"}
                </button>
              </div>
            </div>
          )}

          {tab === "applinks" && (
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1 space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Package Name
                  </label>
                  <AppSelector
                    apps={apps}
                    value={appLinkPkg || null}
                    onChange={(val) => setAppLinkPkg(val ?? "")}
                    disabled={!activeSerial || loadingApps}
                    allLabel="Select an installed app…"
                  />
                  <input
                    type="text"
                    value={appLinkPkg}
                    onChange={(e) => setAppLinkPkg(e.target.value)}
                    placeholder="Or type package name (e.g. com.example.app)"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleInspectAppLinks()}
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
                  onClick={() => void handleVerifyAppLinks()}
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
                      onClick={() => setShowRawLinks((v) => !v)}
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
          )}

          {/* Live Command Preview (shown for deeplink & builder) */}
          {tab !== "applinks" && (
            <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <Terminal className="h-3.5 w-3.5 text-emerald-500" />
                  Live Command Preview
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy("command", previewCommand)}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              </div>
              <pre className="whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-950 p-2.5 font-mono text-[11px] text-emerald-300 dark:border-zinc-800">
                {previewCommand}
              </pre>
            </div>
          )}

          {/* Last Execution Result */}
          {tab !== "applinks" && lastResult && (
            <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {lastResult.success ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-500" />
                  )}
                  <span
                    className={
                      lastResult.success
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    }
                  >
                    {lastResult.success ? "Execution Succeeded" : "Execution Failed"}
                  </span>
                </div>
                {lastResult.launchState && (
                  <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {lastResult.launchState}
                  </span>
                )}
              </div>

              {(lastResult.totalTimeMs !== null ||
                lastResult.waitTimeMs !== null ||
                lastResult.activity) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                    <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
                      <Clock className="h-3 w-3" /> TotalTime
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {lastResult.totalTimeMs !== null ? `${lastResult.totalTimeMs} ms` : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                    <div className="flex items-center gap-1 text-[10px] uppercase text-zinc-400">
                      <Clock className="h-3 w-3" /> WaitTime
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {lastResult.waitTimeMs !== null ? `${lastResult.waitTimeMs} ms` : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                    <div className="text-[10px] uppercase text-zinc-400">Activity</div>
                    <div
                      className="mt-0.5 truncate font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200"
                      title={lastResult.activity ?? ""}
                    >
                      {lastResult.activity ?? "—"}
                    </div>
                  </div>
                </div>
              )}

              {lastResult.stdout && (
                <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-[11px] text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                  {lastResult.stdout}
                </pre>
              )}
              {lastResult.stderr && (
                <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-red-500/30 bg-red-500/5 p-2 font-mono text-[11px] text-red-700 dark:text-red-300">
                  {lastResult.stderr}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Right: History & Presets */}
        <div className="flex max-h-[70vh] min-h-[300px] min-w-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-4 lg:max-h-[calc(100vh-14rem)] dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHistoryTab("history")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  historyTab === "history"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <History className="h-3 w-3" />
                History ({history.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab("presets")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  historyTab === "presets"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <Bookmark className="h-3 w-3" />
                Presets ({presets.length})
              </button>
            </div>
            {historyTab === "history" && history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-[10px] font-medium text-zinc-400 hover:text-red-500"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/70">
            {(historyTab === "history" ? history : presets).length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center p-6 text-center text-xs text-zinc-400">
                {historyTab === "history" ? (
                  <>
                    <History className="mb-2 h-5 w-5 text-zinc-300 dark:text-zinc-700" />
                    <p>No intents executed yet</p>
                  </>
                ) : (
                  <>
                    <Bookmark className="mb-2 h-5 w-5 text-zinc-300 dark:text-zinc-700" />
                    <p>Save frequently used links or broadcasts as presets</p>
                  </>
                )}
              </div>
            ) : (
              (historyTab === "history" ? history : presets).map((item) => (
                <div
                  key={item.id}
                  className="group flex items-start gap-2 px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                >
                  <button
                    type="button"
                    onClick={() => loadRequestIntoForm(item.request)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {item.request.mode}
                      </span>
                      {typeof item.success === "boolean" && (
                        item.success ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                        ) : (
                          <XCircle className="h-3 w-3 shrink-0 text-red-500" />
                        )
                      )}
                      <span className="ml-auto font-mono text-[10px] text-zinc-400">
                        {formatShortTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                      {item.label}
                    </p>
                    {item.command && (
                      <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                        {item.command}
                      </p>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title="Re-run intent"
                      disabled={!activeSerial || running}
                      onClick={() => {
                        loadRequestIntoForm(item.request);
                        void executeIntent(item.request);
                      }}
                      className="rounded p-1 text-zinc-400 hover:bg-emerald-500/15 hover:text-emerald-600 disabled:opacity-30 dark:hover:text-emerald-400"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete"
                      onClick={() => {
                        if (historyTab === "history") {
                          setHistory((prev) => prev.filter((x) => x.id !== item.id));
                        } else {
                          setPresets((prev) => prev.filter((x) => x.id !== item.id));
                        }
                      }}
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
