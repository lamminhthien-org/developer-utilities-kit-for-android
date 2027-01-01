import { Code2, FileJson, FileText, FlaskConical, Terminal } from "lucide-react";
import type {
  CucumberArtifact,
  CucumberLanguage,
  GeneratorFormat,
} from "../../lib/uiInspectorGenerators";

export const FORMAT_TABS: Array<{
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

export const CUCUMBER_ARTIFACTS: Array<{ id: CucumberArtifact; label: string }> = [
  { id: "feature", label: "Feature (.feature)" },
  { id: "steps", label: "Step Definitions" },
  { id: "page-object", label: "Page Object" },
];

export const CUCUMBER_LANGUAGES: Array<{ id: CucumberLanguage; label: string }> = [
  { id: "js-wdio", label: "JS (WDIO)" },
  { id: "java", label: "Java" },
  { id: "python-behave", label: "Python (Behave)" },
];

export function guessScreenName(packageName: string): string {
  const last = packageName.split(".").filter(Boolean).pop() ?? "Current";
  const cap = last.charAt(0).toUpperCase() + last.slice(1);
  return `${cap} Screen`;
}
