import type { UiBounds, UiNode } from "../types";

export interface FlatUiNode {
  node: UiNode;
  depth: number;
  parentId: string | null;
}

export type GeneratorFormat =
  | "json"
  | "adb"
  | "markdown"
  | "appium-cucumber"
  | "maestro";

export type CucumberLanguage = "js-wdio" | "java" | "python-behave";

export type CucumberArtifact = "feature" | "steps" | "page-object";

export interface ActionableElement {
  /** 1-based step index in the generated output */
  step: number;
  node: UiNode;
  /** Human-readable label for docs, comments, and Gherkin steps */
  label: string;
  /** Unique snake_case identifier for variable/method names */
  snakeName: string;
  /** Unique camelCase identifier */
  camelName: string;
  /** Short Android widget class name (e.g. Button, ImageView) */
  shortClass: string;
  /** Short resource-id (after `:id/`) */
  shortId: string;
  /** Best locator strategy for mobile automation */
  preferredLocator: {
    strategy: "accessibilityId" | "id" | "xpath";
    value: string;
  };
  /** Full XPath selector */
  xpath: string;
  /** UiSelector expression for UiAutomator2 */
  uiSelector: string;
  /** Bounds (guaranteed non-null when includeZeroBounds is false) */
  bounds: UiBounds | null;
  /** Ready-to-run ADB tap command */
  adbCommand: string;
  /** Element type hint */
  controlType: "button" | "input" | "checkbox" | "switch" | "list" | "link" | "view";
  /** Is this likely an editable text field? */
  isInput: boolean;
  /** True flags on this node */
  activeFlags: string[];
}

export interface GeneratorOptions {
  screenName: string;
  packageName: string;
  serial: string | null;
  includeSerial: boolean;
  includeSleepSeconds: number;
  cucumberLanguage: CucumberLanguage;
  cucumberArtifact: CucumberArtifact;
}
