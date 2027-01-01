import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/tauri";
import type {
  AppLinkInfo,
  AppPackage,
  IntentExecResult,
  IntentExtra,
  IntentRequest,
  TopActivityInfo,
} from "../../lib/types";
import { useDevicesStore } from "../../store/devices";
import { formatError, useUiStore } from "../../store/ui";
import {
  buildPreviewCommand,
  HISTORY_STORAGE_KEY,
  loadSavedList,
  MAX_HISTORY,
  persistSavedList,
  PRESETS_STORAGE_KEY,
  type SavedIntentItem,
  type TesterTab,
} from "./utils";

export function useIntentTester() {
  const activeSerial = useDevicesStore((s) => s.activeSerial);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<TesterTab>("deeplink");
  const [apps, setApps] = useState<AppPackage[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  const [topActivity, setTopActivity] = useState<TopActivityInfo | null>(null);
  const [loadingTop, setLoadingTop] = useState(false);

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

  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<IntentExecResult | null>(null);

  const [appLinkPkg, setAppLinkPkg] = useState("");
  const [appLinkInfo, setAppLinkInfo] = useState<AppLinkInfo | null>(null);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [verifyingLinks, setVerifyingLinks] = useState(false);
  const [showRawLinks, setShowRawLinks] = useState(false);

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

  const removeCategory = (cat: string) => {
    setCategories((prev) => prev.filter((c) => c !== cat));
  };

  const addExtra = () => {
    setExtras((prev) => [...prev, { key: "", kind: "string", value: "" }]);
  };

  const updateExtra = (idx: number, patch: Partial<IntentExtra>) => {
    setExtras((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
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

  const useTopActivity = (info: TopActivityInfo) => {
    setComponent(info.activity ?? "");
    if (info.packageName) setTargetPackage(info.packageName);
    setBuilderMode("activity");
    setTab("builder");
  };

  const deleteSavedItem = (id: string, from: "history" | "presets") => {
    if (from === "history") {
      setHistory((prev) => prev.filter((x) => x.id !== id));
    } else {
      setPresets((prev) => prev.filter((x) => x.id !== id));
    }
  };

  return {
    activeSerial,
    tab,
    setTab,
    apps,
    loadingApps,
    topActivity,
    loadingTop,
    refreshTopActivity,
    useTopActivity,
    uri,
    setUri,
    action,
    setAction,
    builderMode,
    setBuilderMode,
    component,
    setComponent,
    targetPackage,
    setTargetPackage,
    categories,
    categoryDraft,
    setCategoryDraft,
    addCategory,
    removeCategory,
    extras,
    addExtra,
    updateExtra,
    removeExtra,
    flags,
    setFlags,
    wait,
    setWait,
    running,
    lastResult,
    currentRequest,
    previewCommand,
    handleCopy,
    executeIntent,
    loadRequestIntoForm,
    appLinkPkg,
    setAppLinkPkg,
    appLinkInfo,
    loadingLinks,
    verifyingLinks,
    showRawLinks,
    setShowRawLinks,
    handleInspectAppLinks,
    handleVerifyAppLinks,
    historyTab,
    setHistoryTab,
    history,
    setHistory,
    presets,
    presetName,
    setPresetName,
    handleSavePreset,
    deleteSavedItem,
  };
}
