import type { UiSnapshot } from "../types";
import type { ActionableElement, GeneratorOptions } from "./types";
import { escapeDoubleQuote, escapeMarkdownCell, toSnakeCase } from "./utils";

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
