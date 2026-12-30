import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  FileJson,
  FileText,
  FlaskConical,
  Search,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import type { UiSnapshot } from "../lib/types";
import {
  buildActionableElements,
  detectPackageName,
  filterCandidateNodes,
  generateOutput,
  shortClassName,
  shortResourceId,
  type CucumberArtifact,
  type CucumberLanguage,
  type GeneratorFormat,
} from "../lib/uiInspectorGenerators";
import { useUiStore } from "../store/ui";

interface UiCodeGeneratorModalProps {
  open: boolean;
  snapshot: UiSnapshot;
  activeSerial: string | null;
  onClose: () => void;
}

const FORMAT_TABS: Array<{
  id: GeneratorFormat;
  label: string;
  icon: typeof FileJson;
}> = [
  { id: "json", label: "JSON", icon: FileJson },
  { id: "adb", label: "ADB Commands", icon: Terminal },
  { id: "markdown", label: "Markdown Doc", icon: FileText },
  { id: "appium-cucumber", label: "Appium + Cucumber", icon: FlaskConical },
  { id: "maestro", label: "Maestro YAML", icon: Code2 },
];

const CUCUMBER_ARTIFACTS: Array<{ id: CucumberArtifact; label: string }> = [
  { id: "feature", label: "Feature (.feature)" },
  { id: "steps", label: "Step Definitions" },
  { id: "page-object", label: "Page Object" },
];

const CUCUMBER_LANGUAGES: Array<{ id: CucumberLanguage; label: string }> = [
  { id: "js-wdio", label: "JS (WDIO)" },
  { id: "java", label: "Java" },
  { id: "python-behave", label: "Python (Behave)" },
];

function guessScreenName(packageName: string): string {
  const last = packageName.split(".").filter(Boolean).pop() ?? "Current";
  const cap = last.charAt(0).toUpperCase() + last.slice(1);
  return `${cap} Screen`;
}

export function UiCodeGeneratorModal({
  open,
  snapshot,
  activeSerial,
  onClose,
}: UiCodeGeneratorModalProps) {
  const addToast = useUiStore((s) => s.addToast);

  const detectedPackage = useMemo(
    () => detectPackageName(snapshot),
    [snapshot],
  );

  const [format, setFormat] = useState<GeneratorFormat>("json");
  const [cucumberArtifact, setCucumberArtifact] =
    useState<CucumberArtifact>("feature");
  const [cucumberLanguage, setCucumberLanguage] =
    useState<CucumberLanguage>("js-wdio");

  const [screenName, setScreenName] = useState(() =>
    guessScreenName(detectedPackage),
  );
  const [packageName, setPackageName] = useState(detectedPackage);
  const [includeSerial, setIncludeSerial] = useState(Boolean(activeSerial));
  const [includeSleepSeconds, setIncludeSleepSeconds] = useState(1);

  const [clickableOnly, setClickableOnly] = useState(true);
  const [includeLabeled, setIncludeLabeled] = useState(false);
  const [includeZeroBounds, setIncludeZeroBounds] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  // Refresh defaults when a new snapshot is opened
  useEffect(() => {
    if (!open) return;
    setPackageName(detectedPackage);
    setScreenName(guessScreenName(detectedPackage));
    setIncludeSerial(Boolean(activeSerial));
    const initial = filterCandidateNodes(snapshot, {
      clickableOnly: true,
      includeLabeled: false,
      includeZeroBounds: false,
      search: "",
    });
    setSelectedIds(new Set(initial.map((n) => n.id)));
  }, [open, snapshot, detectedPackage, activeSerial]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const candidates = useMemo(
    () =>
      filterCandidateNodes(snapshot, {
        clickableOnly,
        includeLabeled,
        includeZeroBounds,
        search,
      }),
    [snapshot, clickableOnly, includeLabeled, includeZeroBounds, search],
  );

  // Only generate for currently selected IDs that exist in the snapshot
  const elements = useMemo(
    () =>
      buildActionableElements(snapshot, selectedIds, {
        serial: activeSerial,
        includeSerial,
      }),
    [snapshot, selectedIds, activeSerial, includeSerial],
  );

  const generated = useMemo(
    () =>
      generateOutput(format, snapshot, elements, {
        screenName: screenName.trim() || "Current Screen",
        packageName: packageName.trim() || detectedPackage,
        serial: activeSerial,
        includeSerial,
        includeSleepSeconds,
        cucumberLanguage,
        cucumberArtifact,
      }),
    [
      format,
      snapshot,
      elements,
      screenName,
      packageName,
      detectedPackage,
      activeSerial,
      includeSerial,
      includeSleepSeconds,
      cucumberLanguage,
      cucumberArtifact,
    ],
  );

  if (!open) return null;

  const toggleNode = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const n of candidates) next.add(n.id);
      return next;
    });
  };

  const clearAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const n of candidates) next.delete(n.id);
      return next;
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generated.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      addToast({
        kind: "success",
        title: `Copied ${generated.filename}`,
      });
    } catch {
      addToast({
        kind: "error",
        title: "Failed to copy generated output",
      });
    }
  };

  const handleDownload = () => {
    try {
      const blob = new Blob([generated.code], { type: generated.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = generated.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast({
        kind: "success",
        title: `Downloaded ${generated.filename}`,
      });
    } catch {
      addToast({
        kind: "error",
        title: "Failed to download file",
      });
    }
  };

  const visibleSelectedCount = candidates.filter((n) =>
    selectedIds.has(n.id),
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Generate Instructions &amp; Automation Code
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Export interactive buttons as JSON, ADB commands, Markdown docs, Appium + Cucumber, or Maestro YAML.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: Options & Element Picker */}
          <div className="flex min-h-0 flex-col border-b border-zinc-200 lg:col-span-4 lg:border-b-0 lg:border-r dark:border-zinc-800">
            {/* Metadata Config */}
            <div className="space-y-2.5 border-b border-zinc-200 p-3.5 dark:border-zinc-800">
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Screen Name
                  </span>
                  <input
                    type="text"
                    value={screenName}
                    onChange={(e) => setScreenName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Package
                  </span>
                  <input
                    type="text"
                    value={packageName}
                    onChange={(e) => setPackageName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={clickableOnly}
                    onChange={(e) => setClickableOnly(e.target.checked)}
                    className="rounded border-zinc-300 accent-emerald-600"
                  />
                  Clickable only
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeLabeled}
                    onChange={(e) => setIncludeLabeled(e.target.checked)}
                    disabled={!clickableOnly}
                    className="rounded border-zinc-300 accent-emerald-600 disabled:opacity-40"
                  />
                  + Labeled text
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeZeroBounds}
                    onChange={(e) => setIncludeZeroBounds(e.target.checked)}
                    className="rounded border-zinc-300 accent-emerald-600"
                  />
                  Zero bounds
                </label>
              </div>

              {format === "adb" && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] dark:bg-zinc-900">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                    <input
                      type="checkbox"
                      checked={includeSerial}
                      disabled={!activeSerial}
                      onChange={(e) => setIncludeSerial(e.target.checked)}
                      className="rounded border-zinc-300 accent-emerald-600"
                    />
                    Include <code className="font-mono">-s serial</code>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                    Delay
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.5}
                      value={includeSleepSeconds}
                      onChange={(e) =>
                        setIncludeSleepSeconds(
                          Math.max(0, Number(e.target.value) || 0),
                        )
                      }
                      className="w-12 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    s
                  </label>
                </div>
              )}
            </div>

            {/* Element Picker Header */}
            <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Elements ({visibleSelectedCount}/{candidates.length})
                </span>
                <div className="flex items-center gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={clearAllVisible}
                    className="text-zinc-500 hover:underline dark:text-zinc-400"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter elements…"
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-8 pr-3 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            {/* Element List */}
            <div className="flex-1 overflow-auto p-1.5">
              {candidates.length === 0 ? (
                <div className="flex h-32 items-center justify-center p-4 text-center text-xs text-zinc-400">
                  No elements match the current filter.
                </div>
              ) : (
                candidates.map((node) => {
                  const checked = selectedIds.has(node.id);
                  const displayText =
                    node.text ||
                    node.contentDesc ||
                    (node.resourceId ? shortResourceId(node.resourceId) : "");
                  return (
                    <label
                      key={node.id}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                        checked
                          ? "bg-emerald-500/10 text-zinc-900 dark:bg-emerald-500/15 dark:text-zinc-100"
                          : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNode(node.id)}
                        className="mt-0.5 rounded border-zinc-300 accent-emerald-600"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-semibold text-zinc-800 dark:text-zinc-200">
                            {shortClassName(node.className)}
                          </span>
                          {node.bounds && (
                            <span className="font-mono text-[10px] text-zinc-400">
                              ({node.bounds.centerX}, {node.bounds.centerY})
                            </span>
                          )}
                        </div>
                        {displayText && (
                          <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                            {displayText}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Format Tabs & Code Preview */}
          <div className="flex min-h-0 flex-col lg:col-span-8">
            {/* Format Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/50">
              <div className="flex flex-wrap items-center gap-1">
                {FORMAT_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = format === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFormat(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-sm hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            </div>

            {/* Sub-bar for Appium + Cucumber */}
            {format === "appium-cucumber" && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex items-center gap-1">
                  {CUCUMBER_ARTIFACTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCucumberArtifact(item.id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        cucumberArtifact === item.id
                          ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400"
                          : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {cucumberArtifact !== "feature" && (
                  <div className="flex items-center gap-1">
                    {CUCUMBER_LANGUAGES.map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setCucumberLanguage(lang.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          cucumberLanguage === lang.id
                            ? "bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/30 dark:text-sky-400"
                            : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* File Metadata Strip */}
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-3.5 py-1 text-[10px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400">
              <span className="font-mono">{generated.filename}</span>
              <span>
                {elements.length} selected element
                {elements.length === 1 ? "" : "s"}
              </span>
            </div>

            {/* Code Output */}
            <div className="flex-1 overflow-auto bg-zinc-950 p-4">
              {elements.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                  Select at least one element on the left to generate output.
                </div>
              ) : (
                <pre className="whitespace-pre font-mono text-[11.5px] leading-relaxed text-zinc-100">
                  {generated.code}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
