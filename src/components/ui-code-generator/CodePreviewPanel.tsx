import { Check, Copy, Download } from "lucide-react";
import type {
  CucumberArtifact,
  CucumberLanguage,
  GeneratorFormat,
} from "../../lib/uiInspectorGenerators";
import {
  CUCUMBER_ARTIFACTS,
  CUCUMBER_LANGUAGES,
  FORMAT_TABS,
} from "./constants";

interface CodePreviewPanelProps {
  format: GeneratorFormat;
  cucumberArtifact: CucumberArtifact;
  cucumberLanguage: CucumberLanguage;
  generated: { filename: string; code: string; mime: string };
  elementCount: number;
  copied: boolean;
  onFormatChange: (format: GeneratorFormat) => void;
  onCucumberArtifactChange: (artifact: CucumberArtifact) => void;
  onCucumberLanguageChange: (language: CucumberLanguage) => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function CodePreviewPanel({
  format,
  cucumberArtifact,
  cucumberLanguage,
  generated,
  elementCount,
  copied,
  onFormatChange,
  onCucumberArtifactChange,
  onCucumberLanguageChange,
  onCopy,
  onDownload,
}: CodePreviewPanelProps) {
  return (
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
                onClick={() => onFormatChange(tab.id)}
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
            onClick={onCopy}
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
            onClick={onDownload}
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
                onClick={() => onCucumberArtifactChange(item.id)}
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
                  onClick={() => onCucumberLanguageChange(lang.id)}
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
          {elementCount} selected element
          {elementCount === 1 ? "" : "s"}
        </span>
      </div>

      {/* Code Output */}
      <div className="flex-1 overflow-auto bg-zinc-950 p-4">
        {elementCount === 0 ? (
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
  );
}
