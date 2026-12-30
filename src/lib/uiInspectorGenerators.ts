import type { UiBounds, UiNode, UiSnapshot } from "./types";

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

export function shortClassName(className: string): string {
  const parts = className.split(".");
  return parts[parts.length - 1] || className || "View";
}

export function shortResourceId(resourceId: string): string {
  const idx = resourceId.indexOf(":id/");
  return idx >= 0 ? resourceId.slice(idx + 4) : resourceId;
}

export function flattenUiTree(root: UiNode | null): {
  list: FlatUiNode[];
  byId: Map<string, UiNode>;
  parentMap: Map<string, string | null>;
} {
  const list: FlatUiNode[] = [];
  const byId = new Map<string, UiNode>();
  const parentMap = new Map<string, string | null>();

  if (!root) return { list, byId, parentMap };

  const walk = (node: UiNode, depth: number, parentId: string | null) => {
    list.push({ node, depth, parentId });
    byId.set(node.id, node);
    parentMap.set(node.id, parentId);
    for (const child of node.children) {
      walk(child, depth + 1, node.id);
    }
  };

  walk(root, 0, null);
  return { list, byId, parentMap };
}

function escapeXPathValue(val: string): string {
  return val.replace(/"/g, '\\"');
}

function escapeSingleQuote(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function escapeDoubleQuote(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function escapeMarkdownCell(val: string): string {
  return val.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function escapeGherkinText(val: string): string {
  return val.replace(/"/g, "'").replace(/\r?\n/g, " ").trim();
}

export function buildXPath(
  node: UiNode,
  byId: Map<string, UiNode>,
  parentMap: Map<string, string | null>,
): string {
  if (node.resourceId) {
    return `//*[@resource-id="${escapeXPathValue(node.resourceId)}"]`;
  }
  if (node.contentDesc) {
    return `//*[@content-desc="${escapeXPathValue(node.contentDesc)}"]`;
  }
  if (node.text) {
    return `//${node.className || "*"}[@text="${escapeXPathValue(node.text)}"]`;
  }

  // Positional XPath fallback
  const segments: string[] = [];
  let current: UiNode | undefined = node;
  while (current && current.className !== "hierarchy") {
    const parentId: string | null = parentMap.get(current.id) ?? null;
    const parent: UiNode | undefined = parentId ? byId.get(parentId) : undefined;
    const cls = current.className || "*";
    if (parent) {
      const sameClass = parent.children.filter(
        (c: UiNode) => (c.className || "*") === cls,
      );
      if (sameClass.length > 1) {
        const pos = sameClass.findIndex((c: UiNode) => c.id === current!.id) + 1;
        segments.unshift(`${cls}[${pos}]`);
      } else {
        segments.unshift(cls);
      }
    } else {
      segments.unshift(cls);
    }
    current = parent;
  }
  return `//${segments.join("/") || "*"}`;
}

export function buildUiSelector(node: UiNode): string {
  const parts: string[] = [];
  if (node.resourceId) {
    parts.push(`resourceId("${escapeDoubleQuote(node.resourceId)}")`);
  } else if (node.contentDesc) {
    parts.push(`description("${escapeDoubleQuote(node.contentDesc)}")`);
  } else if (node.text) {
    parts.push(`text("${escapeDoubleQuote(node.text)}")`);
  }
  if (parts.length === 0 && node.className) {
    parts.push(`className("${escapeDoubleQuote(node.className)}")`);
    parts.push(`instance(${node.index})`);
  }
  return `new UiSelector().${parts.join(".")}`;
}

function getChildTextHint(node: UiNode): string {
  for (const child of node.children) {
    if (child.text?.trim()) return child.text.trim();
    if (child.contentDesc?.trim()) return child.contentDesc.trim();
    const nested = getChildTextHint(child);
    if (nested) return nested;
  }
  return "";
}

function inferLabel(node: UiNode): string {
  if (node.text?.trim()) return node.text.trim();
  if (node.contentDesc?.trim()) return node.contentDesc.trim();
  const childHint = getChildTextHint(node);
  if (childHint) return childHint;
  if (node.resourceId?.trim()) {
    return shortResourceId(node.resourceId)
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  return `${shortClassName(node.className)} ${node.id}`;
}

function toSnakeCase(input: string, fallback: string): string {
  const cleaned = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  const base = cleaned || fallback;
  return /^[0-9]/.test(base) ? `el_${base}` : base;
}

function toCamelCase(snake: string): string {
  return snake.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

function toPascalCase(input: string, fallback = "Screen"): string {
  const snake = toSnakeCase(input, fallback);
  const camel = toCamelCase(snake);
  return camel ? camel.charAt(0).toUpperCase() + camel.slice(1) : fallback;
}

function inferControlType(node: UiNode): ActionableElement["controlType"] {
  const cls = node.className.toLowerCase();
  if (cls.includes("edittext") || cls.includes("textfield")) return "input";
  if (cls.includes("switch") || cls.includes("toggle")) return "switch";
  if (cls.includes("checkbox") || cls.includes("radiobutton") || node.checkable)
    return "checkbox";
  if (cls.includes("recyclerview") || cls.includes("listview") || node.scrollable)
    return "list";
  if (cls.includes("button") || cls.includes("imagebutton") || node.clickable)
    return "button";
  return "view";
}

function getActiveFlags(node: UiNode): string[] {
  const flags: string[] = [];
  if (node.clickable) flags.push("clickable");
  if (node.enabled) flags.push("enabled");
  if (node.focusable) flags.push("focusable");
  if (node.focused) flags.push("focused");
  if (node.scrollable) flags.push("scrollable");
  if (node.selected) flags.push("selected");
  if (node.checkable) flags.push("checkable");
  if (node.checked) flags.push("checked");
  if (node.password) flags.push("password");
  return flags;
}

export function detectPackageName(snapshot: UiSnapshot): string {
  const { list } = flattenUiTree(snapshot.root);
  const counts = new Map<string, number>();
  for (const { node } of list) {
    const pkg = node.packageName?.trim();
    if (!pkg) continue;
    counts.set(pkg, (counts.get(pkg) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [pkg, count] of counts.entries()) {
    if (count > bestCount) {
      best = pkg;
      bestCount = count;
    }
  }
  return best || "com.example.app";
}

export function formatAdbTap(
  bounds: UiBounds | null,
  serial: string | null,
  includeSerial: boolean,
): string {
  const prefix = includeSerial && serial ? `adb -s ${serial}` : "adb";
  if (!bounds) {
    return `# No bounds available for this node`;
  }
  return `${prefix} shell input tap ${bounds.centerX} ${bounds.centerY}`;
}

export function buildActionableElements(
  snapshot: UiSnapshot,
  selectedIds: Set<string>,
  options: Pick<GeneratorOptions, "serial" | "includeSerial">,
): ActionableElement[] {
  const { list, byId, parentMap } = flattenUiTree(snapshot.root);
  const usedNames = new Map<string, number>();
  const elements: ActionableElement[] = [];

  for (const { node } of list) {
    if (!selectedIds.has(node.id)) continue;

    const label = inferLabel(node);
    const rawSnake = toSnakeCase(label, `element_${node.id}`).slice(0, 40);
    const count = usedNames.get(rawSnake) ?? 0;
    usedNames.set(rawSnake, count + 1);
    const snakeName = count === 0 ? rawSnake : `${rawSnake}_${count + 1}`;
    const camelName = toCamelCase(snakeName);

    const xpath = buildXPath(node, byId, parentMap);
    const uiSelector = buildUiSelector(node);
    const controlType = inferControlType(node);

    let preferredLocator: ActionableElement["preferredLocator"];
    if (node.contentDesc?.trim()) {
      preferredLocator = {
        strategy: "accessibilityId",
        value: node.contentDesc.trim(),
      };
    } else if (node.resourceId?.trim()) {
      preferredLocator = {
        strategy: "id",
        value: node.resourceId.trim(),
      };
    } else {
      preferredLocator = {
        strategy: "xpath",
        value: xpath,
      };
    }

    elements.push({
      step: elements.length + 1,
      node,
      label,
      snakeName,
      camelName,
      shortClass: shortClassName(node.className),
      shortId: shortResourceId(node.resourceId),
      preferredLocator,
      xpath,
      uiSelector,
      bounds: node.bounds,
      adbCommand: formatAdbTap(node.bounds, options.serial, options.includeSerial),
      controlType,
      isInput: controlType === "input",
      activeFlags: getActiveFlags(node),
    });
  }

  return elements;
}

export function filterCandidateNodes(
  snapshot: UiSnapshot,
  params: {
    clickableOnly: boolean;
    includeLabeled: boolean;
    includeZeroBounds: boolean;
    search: string;
  },
): UiNode[] {
  const { list } = flattenUiTree(snapshot.root);
  const q = params.search.trim().toLowerCase();

  return list
    .map(({ node }) => node)
    .filter((node) => {
      if (node.className === "hierarchy") return false;
      const hasBounds =
        node.bounds !== null &&
        node.bounds.width > 0 &&
        node.bounds.height > 0;
      if (!params.includeZeroBounds && !hasBounds) return false;

      const hasLabel = Boolean(node.text?.trim() || node.contentDesc?.trim());
      if (params.clickableOnly) {
        if (!node.clickable && !(params.includeLabeled && hasLabel)) {
          return false;
        }
      }

      if (q) {
        const hay = [
          node.text,
          node.contentDesc,
          node.resourceId,
          node.className,
          node.id,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
}

// ------------------------------------------------------------
// 1. Instruction JSON
// ------------------------------------------------------------

export function generateInstructionJson(
  snapshot: UiSnapshot,
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const payload = {
    schemaVersion: "1.0",
    screen: options.screenName,
    packageName: options.packageName,
    capturedAt: snapshot.capturedAt,
    deviceSerial: options.includeSerial ? options.serial : undefined,
    viewport: {
      width: snapshot.screenWidth,
      height: snapshot.screenHeight,
    },
    totalInstructions: elements.length,
    instructions: elements.map((el) => ({
      step: el.step,
      id: el.node.id,
      name: el.camelName,
      label: el.label,
      action: el.isInput ? "input_text" : "tap",
      controlType: el.controlType,
      className: el.node.className,
      resourceId: el.node.resourceId || null,
      text: el.node.text || null,
      contentDesc: el.node.contentDesc || null,
      bounds: el.bounds
        ? {
            left: el.bounds.left,
            top: el.bounds.top,
            right: el.bounds.right,
            bottom: el.bounds.bottom,
            width: el.bounds.width,
            height: el.bounds.height,
            centerX: el.bounds.centerX,
            centerY: el.bounds.centerY,
          }
        : null,
      selectors: {
        preferred: el.preferredLocator,
        accessibilityId: el.node.contentDesc || null,
        resourceId: el.node.resourceId || null,
        xpath: el.xpath,
        uiSelector: el.uiSelector,
      },
      flags: el.activeFlags,
      adbCommand: el.adbCommand,
    })),
  };

  return JSON.stringify(payload, null, 2);
}

// ------------------------------------------------------------
// 2. ADB Command List (Shell Script)
// ------------------------------------------------------------

export function generateAdbCommands(
  snapshot: UiSnapshot,
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const target =
    options.includeSerial && options.serial ? `adb -s ${options.serial}` : "adb";
  const lines: string[] = [
    `#!/usr/bin/env bash`,
    `# UI Interaction Script: ${options.screenName}`,
    `# Package: ${options.packageName}`,
    `# Screen: ${snapshot.screenWidth}x${snapshot.screenHeight}`,
    `# Captured: ${snapshot.capturedAt}`,
    `# Elements: ${elements.length}`,
    `#`,
    `# Usage: chmod +x ${toSnakeCase(options.screenName, "screen")}.sh && ./${toSnakeCase(options.screenName, "screen")}.sh`,
    ``,
    `set -euo pipefail`,
    ``,
  ];

  if (options.includeSerial && options.serial) {
    lines.push(`ADB="${target}"`);
  } else {
    lines.push(`ADB="adb"`);
  }
  lines.push(``);

  for (const el of elements) {
    const selectorNote = el.node.resourceId
      ? `id=${el.shortId}`
      : el.node.contentDesc
        ? `desc="${el.node.contentDesc}"`
        : el.node.text
          ? `text="${el.node.text}"`
          : `xpath=${el.xpath}`;

    lines.push(
      `# [${el.step}] Tap "${el.label}" (${el.shortClass} · ${selectorNote})`,
    );
    if (el.bounds) {
      lines.push(
        `$ADB shell input tap ${el.bounds.centerX} ${el.bounds.centerY}`,
      );
    } else {
      lines.push(`# SKIPPED: node has no valid bounds`);
    }
    if (el.isInput) {
      lines.push(`# $ADB shell input text "sample_text"`);
    }
    if (options.includeSleepSeconds > 0) {
      lines.push(`sleep ${options.includeSleepSeconds}`);
    }
    lines.push(``);
  }

  return lines.join("\n").trimEnd() + "\n";
}

// ------------------------------------------------------------
// 3. Helpful Markdown Documentation
// ------------------------------------------------------------

export function generateMarkdownDoc(
  snapshot: UiSnapshot,
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const lines: string[] = [
    `# ${options.screenName} — UI Action & Selector Reference`,
    ``,
    `- **Package:** \`${options.packageName}\``,
    `- **Viewport:** \`${snapshot.screenWidth}×${snapshot.screenHeight}\``,
    `- **Captured:** \`${snapshot.capturedAt}\``,
    `- **Interactive Elements:** \`${elements.length}\``,
    ``,
    `## Elements Summary`,
    ``,
    `| # | Label | Class | Center (x, y) | Preferred Locator | ADB Command |`,
    `| - | ----- | ----- | ------------- | ----------------- | ----------- |`,
  ];

  for (const el of elements) {
    const center = el.bounds
      ? `(${el.bounds.centerX}, ${el.bounds.centerY})`
      : "n/a";
    const loc = `${el.preferredLocator.strategy}: \`${escapeMarkdownCell(el.preferredLocator.value)}\``;
    const cmd = `\`${el.adbCommand}\``;
    lines.push(
      `| ${el.step} | ${escapeMarkdownCell(el.label)} | \`${el.shortClass}\` | ${center} | ${loc} | ${cmd} |`,
    );
  }

  lines.push(``, `## Detailed Instructions`, ``);

  for (const el of elements) {
    lines.push(`### ${el.step}. ${el.label}`);
    lines.push(``);
    lines.push(`- **Type:** \`${el.controlType}\` (\`${el.node.className}\`)`);
    if (el.node.resourceId) {
      lines.push(`- **Resource ID:** \`${el.node.resourceId}\``);
    }
    if (el.node.contentDesc) {
      lines.push(`- **Content Desc:** \`${el.node.contentDesc}\``);
    }
    if (el.node.text) {
      lines.push(`- **Text:** \`${el.node.text}\``);
    }
    if (el.bounds) {
      lines.push(
        `- **Bounds:** \`${el.node.boundsRaw}\` (${el.bounds.width}×${el.bounds.height}, center \`${el.bounds.centerX}, ${el.bounds.centerY}\`)`,
      );
    }
    lines.push(`- **XPath:** \`${el.xpath}\``);
    lines.push(`- **UiSelector:** \`${el.uiSelector}\``);
    lines.push(`- **Flags:** ${el.activeFlags.map((f) => `\`${f}\``).join(", ") || "none"}`);
    lines.push(``);
    lines.push("```bash");
    lines.push(el.adbCommand);
    lines.push("```");
    lines.push(``);
  }

  return lines.join("\n").trimEnd() + "\n";
}

// ------------------------------------------------------------
// 4. Appium + Cucumber Generators
// ------------------------------------------------------------

function jsWdLocator(el: ActionableElement): string {
  switch (el.preferredLocator.strategy) {
    case "accessibilityId":
      return `$('~${escapeSingleQuote(el.preferredLocator.value)}')`;
    case "id":
      return `$('id=${escapeSingleQuote(el.preferredLocator.value)}')`;
    default:
      return `$('${escapeSingleQuote(el.preferredLocator.value)}')`;
  }
}

function javaAppiumBy(el: ActionableElement): string {
  switch (el.preferredLocator.strategy) {
    case "accessibilityId":
      return `AppiumBy.accessibilityId("${escapeDoubleQuote(el.preferredLocator.value)}")`;
    case "id":
      return `AppiumBy.id("${escapeDoubleQuote(el.preferredLocator.value)}")`;
    default:
      return `AppiumBy.xpath("${escapeDoubleQuote(el.preferredLocator.value)}")`;
  }
}

function pythonAppiumBy(el: ActionableElement): string {
  switch (el.preferredLocator.strategy) {
    case "accessibilityId":
      return `(AppiumBy.ACCESSIBILITY_ID, "${escapeDoubleQuote(el.preferredLocator.value)}")`;
    case "id":
      return `(AppiumBy.ID, "${escapeDoubleQuote(el.preferredLocator.value)}")`;
    default:
      return `(AppiumBy.XPATH, "${escapeDoubleQuote(el.preferredLocator.value)}")`;
  }
}

export function generateCucumberFeature(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const lines: string[] = [
    `# Generated by Developer Utilities Kit for Android`,
    `# Package: ${options.packageName}`,
    `Feature: ${options.screenName} interactions`,
    `  As a mobile user`,
    `  I want to interact with elements on the ${options.screenName}`,
    `  So that I can verify the screen controls work correctly`,
    ``,
    `  Background:`,
    `    Given the app "${options.packageName}" is launched`,
    `    And I am on the "${options.screenName}" screen`,
    ``,
    `  @smoke @ui-inspector`,
    `  Scenario: Verify all visible controls are displayed`,
  ];

  for (const el of elements) {
    const safe = escapeGherkinText(el.label);
    lines.push(`    Then I should see the "${safe}" element`);
  }

  lines.push(``);
  lines.push(`  @regression @ui-inspector`);
  lines.push(`  Scenario: Tap interactive controls on ${options.screenName}`);

  elements.forEach((el, idx) => {
    const safe = escapeGherkinText(el.label);
    const kw = idx === 0 ? "When" : "And";
    if (el.isInput) {
      lines.push(`    ${kw} I enter "sample text" into the "${safe}" field`);
    } else {
      lines.push(`    ${kw} I tap on the "${safe}" button`);
    }
  });

  return lines.join("\n").trimEnd() + "\n";
}

function generateJsWdioPageObject(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `// WebdriverIO + Appium Page Object`,
    `// Package: ${options.packageName}`,
    ``,
    `class ${className} {`,
  ];

  for (const el of elements) {
    lines.push(`  /** ${el.label} (${el.shortClass}) */`);
    lines.push(`  get ${el.camelName}() {`);
    lines.push(`    return ${jsWdLocator(el)};`);
    lines.push(`  }`);
    lines.push(``);
  }

  for (const el of elements) {
    const methodSuffix = toPascalCase(el.camelName, "Element");
    if (el.isInput) {
      lines.push(`  async enter${methodSuffix}(value) {`);
      lines.push(`    await this.${el.camelName}.waitForDisplayed();`);
      lines.push(`    await this.${el.camelName}.setValue(value);`);
      lines.push(`  }`);
    } else {
      lines.push(`  async tap${methodSuffix}() {`);
      lines.push(`    await this.${el.camelName}.waitForDisplayed();`);
      lines.push(`    await this.${el.camelName}.click();`);
      lines.push(`  }`);
    }
    lines.push(``);
  }

  lines.push(`}`);
  lines.push(``);
  lines.push(`module.exports = new ${className}();`);
  return lines.join("\n").trimEnd() + "\n";
}

function generateJsWdioSteps(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const pageFile = `${toSnakeCase(options.screenName, "screen")}.page`;
  const pageVar = `${toCamelCase(toSnakeCase(options.screenName, "screen"))}Page`;

  const lines: string[] = [
    `// WebdriverIO + Cucumber Step Definitions`,
    `// npm i -D @wdio/cucumber-framework @wdio/appium-service`,
    `const { Given, When, Then } = require('@wdio/cucumber-framework');`,
    `const { expect } = require('expect-webdriverio');`,
    `const ${pageVar} = require('../pageobjects/${pageFile}');`,
    ``,
    `const ELEMENT_MAP = {`,
  ];

  for (const el of elements) {
    lines.push(
      `  '${escapeSingleQuote(escapeGherkinText(el.label))}': () => ${pageVar}.${el.camelName},`,
    );
  }

  lines.push(
    `};`,
    ``,
    `Given('the app {string} is launched', async (appPackage) => {`,
    `  await driver.activateApp(appPackage);`,
    `});`,
    ``,
    `Given('I am on the {string} screen', async (_screenName) => {`,
    `  // Add screen readiness assertion here if needed`,
    `  await driver.pause(500);`,
    `});`,
    ``,
    `Then('I should see the {string} element', async (label) => {`,
    `  const getter = ELEMENT_MAP[label];`,
    `  if (!getter) throw new Error(\`Unknown element label: \${label}\`);`,
    `  await expect(getter()).toBeDisplayed();`,
    `});`,
    ``,
    `When('I tap on the {string} button', async (label) => {`,
    `  const getter = ELEMENT_MAP[label];`,
    `  if (!getter) throw new Error(\`Unknown element label: \${label}\`);`,
    `  const el = getter();`,
    `  await el.waitForDisplayed({ timeout: 10000 });`,
    `  await el.click();`,
    `});`,
    ``,
    `When('I enter {string} into the {string} field', async (text, label) => {`,
    `  const getter = ELEMENT_MAP[label];`,
    `  if (!getter) throw new Error(\`Unknown element label: \${label}\`);`,
    `  const el = getter();`,
    `  await el.waitForDisplayed({ timeout: 10000 });`,
    `  await el.setValue(text);`,
    `});`,
  );

  return lines.join("\n").trimEnd() + "\n";
}

function generateJavaPageObject(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `// Appium Java Client 9+ Page Object`,
    `// Package: ${options.packageName}`,
    `import io.appium.java_client.AppiumBy;`,
    `import io.appium.java_client.android.AndroidDriver;`,
    `import org.openqa.selenium.By;`,
    `import org.openqa.selenium.WebElement;`,
    ``,
    `public class ${className} {`,
    `    private final AndroidDriver driver;`,
    ``,
    `    public ${className}(AndroidDriver driver) {`,
    `        this.driver = driver;`,
    `    }`,
    ``,
  ];

  for (const el of elements) {
    lines.push(`    // ${el.label} (${el.shortClass})`);
    lines.push(`    public static final By ${el.snakeName.toUpperCase()} = ${javaAppiumBy(el)};`);
  }

  lines.push(``);
  lines.push(`    public WebElement find(By locator) {`);
  lines.push(`        return driver.findElement(locator);`);
  lines.push(`    }`);
  lines.push(``);

  for (const el of elements) {
    const methodSuffix = toPascalCase(el.camelName, "Element");
    if (el.isInput) {
      lines.push(`    public void enter${methodSuffix}(String value) {`);
      lines.push(`        find(${el.snakeName.toUpperCase()}).sendKeys(value);`);
      lines.push(`    }`);
    } else {
      lines.push(`    public void tap${methodSuffix}() {`);
      lines.push(`        find(${el.snakeName.toUpperCase()}).click();`);
      lines.push(`    }`);
    }
    lines.push(``);
  }

  lines.push(`}`);
  return lines.join("\n").trimEnd() + "\n";
}

function generateJavaSteps(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Steps`;
  const pageClass = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `// Cucumber + Appium Java Step Definitions`,
    `import io.appium.java_client.android.AndroidDriver;`,
    `import io.cucumber.java.en.*;`,
    `import org.openqa.selenium.By;`,
    `import org.openqa.selenium.WebElement;`,
    `import java.util.Map;`,
    `import static org.junit.jupiter.api.Assertions.assertTrue;`,
    ``,
    `public class ${className} {`,
    `    private final AndroidDriver driver;`,
    ``,
    `    private static final Map<String, By> ELEMENTS = Map.ofEntries(`,
  ];

  elements.forEach((el, idx) => {
    const comma = idx === elements.length - 1 ? "" : ",";
    lines.push(
      `        Map.entry("${escapeDoubleQuote(escapeGherkinText(el.label))}", ${pageClass}.${el.snakeName.toUpperCase()})${comma}`,
    );
  });

  lines.push(
    `    );`,
    ``,
    `    public ${className}(AndroidDriver driver) {`,
    `        this.driver = driver;`,
    `    }`,
    ``,
    `    private WebElement resolve(String label) {`,
    `        By locator = ELEMENTS.get(label);`,
    `        if (locator == null) throw new IllegalArgumentException("Unknown element: " + label);`,
    `        return driver.findElement(locator);`,
    `    }`,
    ``,
    `    @Given("the app {string} is launched")`,
    `    public void appIsLaunched(String appPackage) {`,
    `        driver.activateApp(appPackage);`,
    `    }`,
    ``,
    `    @Given("I am on the {string} screen")`,
    `    public void onScreen(String screenName) {`,
    `        // Add screen readiness assertion here if needed`,
    `    }`,
    ``,
    `    @Then("I should see the {string} element")`,
    `    public void shouldSeeElement(String label) {`,
    `        assertTrue(resolve(label).isDisplayed(), label + " should be visible");`,
    `    }`,
    ``,
    `    @When("I tap on the {string} button")`,
    `    public void tapButton(String label) {`,
    `        resolve(label).click();`,
    `    }`,
    ``,
    `    @When("I enter {string} into the {string} field")`,
    `    public void enterIntoField(String text, String label) {`,
    `        resolve(label).sendKeys(text);`,
    `    }`,
    `}`,
  );

  return lines.join("\n").trimEnd() + "\n";
}

function generatePythonPageObject(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `# Appium Python Client Page Object`,
    `# Package: ${options.packageName}`,
    `from appium.webdriver.common.appiumby import AppiumBy`,
    ``,
    ``,
    `class ${className}:`,
  ];

  for (const el of elements) {
    lines.push(`    # ${el.label} (${el.shortClass})`);
    lines.push(`    ${el.snakeName.toUpperCase()} = ${pythonAppiumBy(el)}`);
  }

  lines.push(
    ``,
    `    LOCATORS = {`,
  );

  for (const el of elements) {
    lines.push(
      `        "${escapeDoubleQuote(escapeGherkinText(el.label))}": ${el.snakeName.toUpperCase()},`,
    );
  }

  lines.push(
    `    }`,
    ``,
    `    def __init__(self, driver):`,
    `        self.driver = driver`,
    ``,
    `    def find(self, label: str):`,
    `        locator = self.LOCATORS[label]`,
    `        return self.driver.find_element(*locator)`,
    ``,
    `    def tap(self, label: str):`,
    `        self.find(label).click()`,
    ``,
    `    def enter_text(self, label: str, value: str):`,
    `        self.find(label).send_keys(value)`,
  );

  return lines.join("\n").trimEnd() + "\n";
}

function generatePythonBehaveSteps(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const pageClass = `${toPascalCase(options.screenName, "Screen")}Page`;
  const pageModule = `${toSnakeCase(options.screenName, "screen")}_page`;
  const lines: string[] = [
    `# Behave + Appium Python Step Definitions`,
    `# pip install behave Appium-Python-Client`,
    `from behave import given, when, then`,
    `from pages.${pageModule} import ${pageClass}`,
    ``,
    ``,
    `@given('the app "{app_package}" is launched')`,
    `def step_launch_app(context, app_package):`,
    `    context.driver.activate_app(app_package)`,
    `    context.page = ${pageClass}(context.driver)`,
    ``,
    ``,
    `@given('I am on the "{screen_name}" screen')`,
    `def step_on_screen(context, screen_name):`,
    `    # Add screen readiness check here (${elements.length} known elements)`,
    `    pass`,
    ``,
    ``,
    `@then('I should see the "{label}" element')`,
    `def step_should_see(context, label):`,
    `    assert context.page.find(label).is_displayed(), f"{label} is not visible"`,
    ``,
    ``,
    `@when('I tap on the "{label}" button')`,
    `def step_tap_button(context, label):`,
    `    context.page.tap(label)`,
    ``,
    ``,
    `@when('I enter "{text}" into the "{label}" field')`,
    `def step_enter_text(context, text, label):`,
    `    context.page.enter_text(label, text)`,
  ];

  return lines.join("\n").trimEnd() + "\n";
}

export function generateAppiumCucumber(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  if (options.cucumberArtifact === "feature") {
    return generateCucumberFeature(elements, options);
  }
  if (options.cucumberArtifact === "page-object") {
    switch (options.cucumberLanguage) {
      case "java":
        return generateJavaPageObject(elements, options);
      case "python-behave":
        return generatePythonPageObject(elements, options);
      default:
        return generateJsWdioPageObject(elements, options);
    }
  }
  // steps
  switch (options.cucumberLanguage) {
    case "java":
      return generateJavaSteps(elements, options);
    case "python-behave":
      return generatePythonBehaveSteps(elements, options);
    default:
      return generateJsWdioSteps(elements, options);
  }
}

// ------------------------------------------------------------
// 5. Maestro YAML Flow
// ------------------------------------------------------------

export function generateMaestroFlow(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const lines: string[] = [
    `appId: ${options.packageName}`,
    `name: ${options.screenName} Flow`,
    `---`,
    `- launchApp`,
    ``,
  ];

  for (const el of elements) {
    lines.push(`# [${el.step}] ${el.label} (${el.shortClass})`);
    if (el.node.resourceId) {
      lines.push(`- tapOn:`);
      lines.push(`    id: "${escapeDoubleQuote(el.node.resourceId)}"`);
    } else if (el.node.text) {
      lines.push(`- tapOn: "${escapeDoubleQuote(el.node.text)}"`);
    } else if (el.node.contentDesc) {
      lines.push(`- tapOn: "${escapeDoubleQuote(el.node.contentDesc)}"`);
    } else if (el.bounds) {
      lines.push(`- tapOn:`);
      lines.push(`    point: "${el.bounds.centerX},${el.bounds.centerY}"`);
    }
    if (el.isInput) {
      lines.push(`- inputText: "sample text"`);
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function generateOutput(
  format: GeneratorFormat,
  snapshot: UiSnapshot,
  elements: ActionableElement[],
  options: GeneratorOptions,
): { code: string; filename: string; mime: string } {
  const slug = toSnakeCase(options.screenName, "screen");

  switch (format) {
    case "json":
      return {
        code: generateInstructionJson(snapshot, elements, options),
        filename: `${slug}-instructions.json`,
        mime: "application/json",
      };
    case "adb":
      return {
        code: generateAdbCommands(snapshot, elements, options),
        filename: `${slug}-tap-commands.sh`,
        mime: "text/x-shellscript",
      };
    case "markdown":
      return {
        code: generateMarkdownDoc(snapshot, elements, options),
        filename: `${slug}-ui-guide.md`,
        mime: "text/markdown",
      };
    case "maestro":
      return {
        code: generateMaestroFlow(elements, options),
        filename: `${slug}-flow.yaml`,
        mime: "application/x-yaml",
      };
    case "appium-cucumber": {
      let ext = "js";
      let suffix = "steps";
      if (options.cucumberArtifact === "feature") {
        ext = "feature";
        suffix = "";
      } else if (options.cucumberArtifact === "page-object") {
        suffix = "page";
        ext =
          options.cucumberLanguage === "java"
            ? "java"
            : options.cucumberLanguage === "python-behave"
              ? "py"
              : "js";
      } else {
        ext =
          options.cucumberLanguage === "java"
            ? "java"
            : options.cucumberLanguage === "python-behave"
              ? "py"
              : "js";
      }

      const filename =
        options.cucumberArtifact === "feature"
          ? `${slug}.feature`
          : `${slug}.${suffix}.${ext}`;

      return {
        code: generateAppiumCucumber(elements, options),
        filename,
        mime: "text/plain",
      };
    }
  }
}
