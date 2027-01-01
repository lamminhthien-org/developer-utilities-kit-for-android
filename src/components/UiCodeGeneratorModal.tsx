import { useEffect, useMemo, useState } from "react";
import { Sparkles, X } from "lucide-react";
import type { UiSnapshot } from "../lib/types";
import {
  buildActionableElements,
  detectPackageName,
  filterCandidateNodes,
  generateOutput,
  type CucumberArtifact,
  type CucumberLanguage,
  type GeneratorFormat,
} from "../lib/uiInspectorGenerators";
import { useUiStore } from "../store/ui";
import { CodePreviewPanel } from "./ui-code-generator/CodePreviewPanel";
import { guessScreenName } from "./ui-code-generator/constants";
import { ElementPickerPanel } from "./ui-code-generator/ElementPickerPanel";

interface UiCodeGeneratorModalProps {
  open: boolean;
  snapshot: UiSnapshot;
  activeSerial: string | null;
  onClose: () => void;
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
          <ElementPickerPanel
            format={format}
            activeSerial={activeSerial}
            screenName={screenName}
            packageName={packageName}
            includeSerial={includeSerial}
            includeSleepSeconds={includeSleepSeconds}
            clickableOnly={clickableOnly}
            includeLabeled={includeLabeled}
            includeZeroBounds={includeZeroBounds}
            search={search}
            candidates={candidates}
            selectedIds={selectedIds}
            visibleSelectedCount={visibleSelectedCount}
            onScreenNameChange={setScreenName}
            onPackageNameChange={setPackageName}
            onIncludeSerialChange={setIncludeSerial}
            onIncludeSleepSecondsChange={setIncludeSleepSeconds}
            onClickableOnlyChange={setClickableOnly}
            onIncludeLabeledChange={setIncludeLabeled}
            onIncludeZeroBoundsChange={setIncludeZeroBounds}
            onSearchChange={setSearch}
            onToggleNode={toggleNode}
            onSelectAllVisible={selectAllVisible}
            onClearAllVisible={clearAllVisible}
          />

          <CodePreviewPanel
            format={format}
            cucumberArtifact={cucumberArtifact}
            cucumberLanguage={cucumberLanguage}
            generated={generated}
            elementCount={elements.length}
            copied={copied}
            onFormatChange={setFormat}
            onCucumberArtifactChange={setCucumberArtifact}
            onCucumberLanguageChange={setCucumberLanguage}
            onCopy={() => void handleCopy()}
            onDownload={handleDownload}
          />
        </div>
      </div>
    </div>
  );
}
